// Lit la fenêtre Dofus par capture d'écran, à la demande de l'import. Aucune action dans le jeu :
// ni clic, ni touche, ni lecture de la mémoire ou du réseau. L'image reste en mémoire et n'est jamais enregistrée.
const path = require('node:path');

const MAX_SIDE = 2560;
// Assez fin pour qu'une seule ligne de texte différente se voie
const PROBE = { width: 640, height: 360 };
let worker = null;
let stopWorker = null;
let lastProbe = null;

function getWorker() {
  if (!worker) {
    const { createWorker, OEM, PSM } = require('tesseract.js');
    const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
    const loading = createWorker('fra', OEM.LSTM_ONLY, { langPath, gzip: true, cacheMethod: 'none' });
    worker = loading.then((w) => async (png) => {
      const lines = [];
      // Le mode « épars » lit les colonnes, le mode « bloc » les petits textes isolés comme « 5/5 »
      for (const mode of [PSM.SPARSE_TEXT, PSM.SINGLE_BLOCK]) {
        await w.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: '150' });
        const { data } = await w.recognize(png, {}, { blocks: true, text: false });
        lines.push(...toLines(data.blocks));
      }
      return lines;
    });
    stopWorker = () => loading.then((w) => w.terminate());
    worker.catch(() => { worker = null; });
  }
  return worker;
}

async function stopCapture() {
  const stop = stopWorker;
  worker = null;
  stopWorker = null;
  lastProbe = null;
  if (stop) await stop().catch(() => {});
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

// Texte sombre sur fond clair, agrandi : bien mieux lu que le texte clair des interfaces du jeu
function prepare(nativeImage, image) {
  const { width, height } = image.getSize();
  const factor = height <= 1200 ? 2 : 1.5;
  const big = image.resize({ width: Math.round(width * factor), height: Math.round(height * factor), quality: 'best' });
  const size = big.getSize();
  const pixels = Buffer.from(big.toBitmap());
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = (pixels[i] * 29 + pixels[i + 1] * 150 + pixels[i + 2] * 77) >> 8;
    pixels[i] = grey;
    sum += grey;
  }
  const invert = sum / (pixels.length / 4) < 128;
  for (let i = 0; i < pixels.length; i += 4) {
    const v = invert ? 255 - pixels[i] : pixels[i];
    pixels[i] = v;
    pixels[i + 1] = v;
    pixels[i + 2] = v;
    pixels[i + 3] = 255;
  }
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

  const recognize = await getWorker();
  const lines = await recognize(prepare(nativeImage, source.thumbnail));
  lastProbe = probe;
  return { status: 'read', lines };
}

module.exports = { readWindow, stopCapture, toLines, isSame, isBlank };
