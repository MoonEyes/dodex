// Lit la fenêtre Dofus par capture d'écran, à la demande de l'import. Aucune action dans le jeu :
// ni clic, ni touche, ni lecture de la mémoire ou du réseau. L'image reste en mémoire et n'est jamais enregistrée.
const path = require('node:path');

const MAX_SIDE = 2560;
// Assez fin pour qu'une seule ligne de texte différente se voie
const PROBE = { width: 640, height: 360 };
let workers = null;
let lastProbe = null;

// Le mode « épars » lit les colonnes, le mode « bloc » les petits textes isolés comme « 5/5 » : les deux en parallèle
function getWorkers() {
  if (!workers) {
    const { createWorker, OEM, PSM } = require('tesseract.js');
    const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
    workers = [PSM.SPARSE_TEXT, PSM.SINGLE_BLOCK].map(async (mode) => {
      const worker = await createWorker('fra', OEM.LSTM_ONLY, { langPath, gzip: true, cacheMethod: 'none' });
      await worker.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: '150' });
      return worker;
    });
    Promise.all(workers).catch(() => { workers = null; });
  }
  return Promise.all(workers);
}

async function recognize(png) {
  const engines = await getWorkers();
  const results = await Promise.all(engines.map((worker) => worker.recognize(png, {}, { blocks: true, text: false })));
  return results.flatMap(({ data }) => toLines(data.blocks));
}

async function stopCapture() {
  const current = workers ?? [];
  workers = null;
  lastProbe = null;
  await Promise.allSettled(current.map((loading) => loading.then((worker) => worker.terminate())));
}

function probeOf(image) {
  return image.resize({ ...PROBE, quality: 'good' }).toBitmap();
}

// Une fenêtre réduite ou en plein écran exclusif donne une image unie
function isBlank(probe) {
  let min = 255;
  let max = 0;
  for (let i = 1; i < probe.length; i += 4) {
    if (probe[i] < min) min = probe[i];
    if (probe[i] > max) max = probe[i];
  }
  return max - min < 6;
}

// Un défilement ou une infobulle suffit à relancer la lecture, pas une légère variation de lumière
function isSame(a, b) {
  if (!a || a.length !== b.length) return false;
  let changed = 0;
  for (let i = 1; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 14) changed += 1;
  return changed < 24;
}

// Écart de chaque point à la moyenne de son voisinage : le texte ressort noir sur blanc, qu'il soit clair ou sombre
// et quelle que soit la couleur du thème choisi en jeu (les titres blancs sur bandeau coloré étaient sinon illisibles)
function localContrast(pixels, width, height, radius) {
  const row = width + 1;
  const sums = new Float64Array(row * (height + 1));
  const grey = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    let line = 0;
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const v = (pixels[i] * 29 + pixels[i + 1] * 150 + pixels[i + 2] * 77) >> 8;
      grey[y * width + x] = v;
      line += v;
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + line;
    }
  }
  for (let y = 0; y < height; y += 1) {
    const top = Math.max(0, y - radius) * row;
    const bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x += 1) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const area = (right - left) * (bottom - top / row);
      const mean = (sums[bottom * row + right] - sums[top + right] - sums[bottom * row + left] + sums[top + left]) / area;
      const i = (y * width + x) * 4;
      const ink = Math.min(255, Math.max(0, (Math.abs(grey[y * width + x] - mean) - 25) * 2.4));
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255 - ink;
      pixels[i + 3] = 255;
    }
  }
}

function prepare(nativeImage, image) {
  const { width, height } = image.getSize();
  const factor = height <= 1200 ? 2 : 1.5;
  const big = image.resize({ width: Math.round(width * factor), height: Math.round(height * factor), quality: 'best' });
  const size = big.getSize();
  const pixels = Buffer.from(big.toBitmap());
  localContrast(pixels, size.width, size.height, Math.round(12 * factor));
  return nativeImage.createFromBitmap(pixels, size).toPNG();
}

// Deux colonnes sur la même ligne sont séparées par un blanc bien plus large qu'une espace
function toLines(blocks) {
  const lines = [];
  for (const block of blocks || []) for (const par of block.paragraphs) for (const line of par.lines) {
    let current = null;
    for (const word of line.words) {
      if (word.confidence < 30 || !word.text.trim()) continue;
      const { x0, y0, x1, y1 } = word.bbox;
      if (current && x0 - current.x1 < (current.y1 - current.y0) * 1.6) {
        current.text += ` ${word.text}`;
        current.x1 = x1;
        current.y0 = Math.min(current.y0, y0);
        current.y1 = Math.max(current.y1, y1);
      } else {
        current = { text: word.text, x0, y0, x1, y1 };
        lines.push(current);
      }
    }
  }
  return lines;
}

async function readWindow({ desktopCapturer, nativeImage, screen }, title) {
  const { size, scaleFactor } = screen.getPrimaryDisplay();
  const ratio = Math.min(1, MAX_SIDE / (size.width * scaleFactor));
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: Math.round(size.width * scaleFactor * ratio), height: Math.round(size.height * scaleFactor * ratio) },
  });
  const source = sources.find((s) => s.name === title);
  if (!source || source.thumbnail.isEmpty()) return { status: 'not-found' };

  const probe = probeOf(source.thumbnail);
  if (isBlank(probe)) return { status: 'blank' };
  if (isSame(lastProbe, probe)) return { status: 'unchanged' };

  const lines = await recognize(prepare(nativeImage, source.thumbnail));
  lastProbe = probe;
  return { status: 'read', lines };
}

module.exports = { readWindow, stopCapture, toLines, isSame, isBlank, localContrast };
