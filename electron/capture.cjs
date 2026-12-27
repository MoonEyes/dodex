// Lit la fenêtre Dofus par capture d'écran, à la demande de l'import. Aucune action dans le jeu :
// ni clic, ni touche, ni lecture de la mémoire ou du réseau. L'image reste en mémoire et n'est jamais enregistrée.
const path = require('node:path');
const { READABLE_SIDE, createDigitReader, findGrids, fingerprint, itemCells, quantityStrips } = require('./slots.cjs');

const MAX_SIDE = 2560;
// Assez fin pour qu'une seule ligne de texte différente se voie
const PROBE = { width: 640, height: 360 };
let workers = null;
let lastProbe = null;
let lastWindow = '';
// Un moteur arrêté ne répond plus jamais à la lecture qu'il faisait : `stopped` libère celui qui attend
let session = newSession();
function newSession() {
  let stop;
  const stopped = new Promise((resolve) => { stop = () => resolve({ status: 'interrupted' }); });
  return { stop, stopped };
}
/** À prendre avant de préparer une lecture : si l'import se ferme entre-temps, elle ne redémarre pas les moteurs. */
const captureSession = () => session;
const digitReader = createDigitReader();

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

async function recognize(png, engines) {
  const results = await Promise.all(engines.map((worker) => worker.recognize(png, {}, { blocks: true, text: false })));
  return results.flatMap(({ data }) => toLines(data.blocks));
}

async function stopCapture() {
  const current = workers ?? [];
  workers = null;
  lastProbe = null;
  session.stop();
  session = newSession();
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

// Agrandissement avant lecture du texte : les positions des lignes sont données dans cette image agrandie
const zoomOf = (height) => (height <= 1200 ? 2 : 1.5);

function prepare(nativeImage, image) {
  const { width, height } = image.getSize();
  const factor = zoomOf(height);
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

// Toutes les quantités sont lues d'un coup, empilées dans une seule image ne contenant que leurs chiffres
async function readQuantities(nativeImage, worker, strips, reader) {
  const { width, height } = strips[0];
  const pad = Math.round(height * 0.4);
  const row = height + 2 * pad;
  const filled = strips.map((strip, cell) => ({ strip, cell })).filter(({ strip }) => strip.marks > 0);
  // Une case sans aucun chiffre contient un seul objet
  const result = strips.map((strip) => (strip.doubtful ? null : 1));
  if (!filled.length) return result;
  const sheet = { width: width + 4 * pad, height: row * filled.length };
  const ink = Buffer.alloc(sheet.width * sheet.height * 4, 255);
  filled.forEach(({ strip }, n) => {
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
      const q = ((n * row + pad + y) * sheet.width + 2 * pad + x) * 4;
      ink[q] = ink[q + 1] = ink[q + 2] = 255 - strip.ink[y * width + x];
    }
  });
  const factor = Math.max(1, 60 / height);
  const big = nativeImage.createFromBitmap(ink, sheet)
    .resize({ width: Math.round(sheet.width * factor), height: Math.round(sheet.height * factor), quality: 'best' });
  await worker.setParameters({ tessedit_char_whitelist: '0123456789' });
  let blocks;
  try {
    ({ data: { blocks } } = await worker.recognize(big.toPNG(), {}, { blocks: true, text: false }));
  } finally {
    await worker.setParameters({ tessedit_char_whitelist: '' });
  }
  const words = filled.map(() => []);
  for (const block of blocks || []) for (const par of block.paragraphs) for (const line of par.lines) for (const word of line.words) {
    words[Math.floor((word.bbox.y0 + word.bbox.y1) / 2 / factor / row)]?.push(word);
  }
  filled.forEach(({ strip, cell }, n) => {
    const text = words[n].sort((a, b) => a.bbox.x0 - b.bbox.x0).map((w) => w.text).join('').replace(/\s/g, '');
    // Autant de chiffres lus que de signes vus, sinon la quantité reste à vérifier par le joueur
    const sure = /^[1-9]\d*$/.test(text) && text.length === strip.marks && words[n].every((w) => w.confidence >= 90);
    result[cell] = sure ? Number(text) : null;
    if (sure && !strip.doubtful) reader.learn(strip, text);
  });
  return result;
}

// Les barres de sorts et de raccourcis sont aussi des grilles, mais n'ont que deux ou trois rangées
const MIN_ROWS = 4;

async function readGrids(nativeImage, image, engines) {
  const { width, height } = image.getSize();
  const pixels = image.toBitmap();
  const found = findGrids(pixels, width, height).filter((grid) => grid.rows >= MIN_ROWS);
  const grids = [];
  const pending = [];
  for (const grid of found) {
    const strips = quantityStrips(pixels, width, grid.cells, grid.side);
    const prints = grid.cells.map((cell, i) => fingerprint(pixels, width, cell, grid.side, strips[i].box));
    const { end, dim } = itemCells(prints, grid.columns);
    const cells = grid.cells.map((cell, i) => ({ ...cell, strip: strips[i], print: prints[i] })).slice(0, end).filter((c) => c.print);
    if (!cells.length) continue;
    const quantities = await readQuantities(nativeImage, engines[1], cells.map((c) => c.strip), digitReader);
    const last = grid.cells[grid.cells.length - 1];
    pending.push(...cells.map((c, i) => ({ strip: c.strip, slot: i, grid: grids.length })).filter(({ slot }) => quantities[slot] === null));
    grids.push({
      dim, columns: grid.columns, rows: grid.rows, side: grid.side,
      slots: cells.map((cell, i) => ({
        rank: cell.rank,
        print: cell.print,
        qty: quantities[i],
        icon: image.crop({ x: cell.x, y: cell.y, width: grid.side, height: grid.side }).resize({ width: 48, height: 48 }).toDataURL(),
      })),
      area: { x0: grid.cells[0].x, y0: grid.cells[0].y, x1: last.x + grid.side, y1: last.y + grid.side },
    });
  }
  // Une fois tous les chiffres nets appris, dans le sac comme dans le coffre
  for (const { strip, slot, grid } of pending) grids[grid].slots[slot].qty = digitReader.read(strip);
  return { grids, tooSmall: found.some((grid) => grid.side < READABLE_SIDE) };
}

const TABS = [['running', /^en ?cours \(\d+\)$/], ['finished', /^terminees \(\d+\)$/], ['hidden', /^masquees \(\d+\)$/]];

/**
 * Onglet ouvert du livre de quêtes : son trait de soulignement est bien plus clair que celui des deux autres.
 * `right` est le bord droit des onglets, donc de la liste. `null` au moindre doute : le joueur répondra.
 */
function readQuestTab(lines, pixels, { width, height }, factor) {
  const plain = lines.map((l) => ({ ...l, text: l.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() }));
  const tabs = TABS.map(([name, pattern]) => ({ name, line: plain.find((l) => pattern.test(l.text)) }));
  if (tabs.some((t) => !t.line)) return null;
  const [first] = tabs;
  if (tabs.some(({ line }) => Math.abs(line.y0 - first.line.y0) > first.line.y1 - first.line.y0)) return null;
  const rated = tabs.map(({ name, line }) => {
    const side = (line.x1 - line.x0) / 4;
    const [x0, x1, y0, y1] = [line.x0 + side, line.x1 - side, line.y1 + 2, line.y1 + (line.y1 - line.y0) * 0.9].map((v) => Math.round(v / factor));
    let glow = 0;
    for (let y = y0; y <= Math.min(y1, height - 1); y += 1) {
      let sum = 0;
      for (let x = x0; x < Math.min(x1, width); x += 1) {
        const i = (y * width + x) * 4;
        sum += pixels[i] * 0.11 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.3;
      }
      glow = Math.max(glow, sum / Math.max(1, x1 - x0));
    }
    return { name, glow };
  }).sort((a, b) => b.glow - a.glow);
  if (rated[0].glow < 90 || rated[0].glow < rated[1].glow * 1.4) return null;
  return { name: rated[0].name, right: Math.max(...tabs.map((t) => t.line.x1)) };
}

/** Pastille verte pleine juste avant le texte, ou au début si la lecture l'a prise pour une lettre. */
function isTicked(line, pixels, { width, height }, factor) {
  const [x0, y0, y1] = [line.x0, line.y0, line.y1].map((v) => v / factor);
  const tall = y1 - y0;
  let green = 0;
  for (let y = Math.max(0, Math.round(y0 - tall * 0.2)); y < Math.min(height, y1 + tall * 0.2); y += 1) {
    for (let x = Math.max(0, Math.round(x0 - tall * 2.4)); x < Math.min(width, x0 + tall); x += 1) {
      const i = (y * width + x) * 4;
      const [b, g, r] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (g > 150 && g - r > 40 && g - b > 50) green += 1;
    }
  }
  return green >= tall * tall * 0.4;
}

/** Fenêtre demandée. Deux fenêtres au même titre, un processus ou une fenêtre remplacés : rien n'est lu. */
function pickWindow(windows, { title, id, handle }) {
  const same = windows.filter((w) => w.MainWindowTitle === title);
  if (same.length > 1) return { status: 'ambiguous' };
  if (!same.length || !(Number.isSafeInteger(handle) && handle > 0) || same[0].Id !== id || same[0].Handle !== handle) return { status: 'not-found' };
  return { title, id, handle, size: [same[0].Width, same[0].Height] };
}

/** Image à lire : celle de la fenêtre du processus Dofus. Un titre seul ne prouve rien, une autre application peut porter le même. */
function pickSource(sources, { title, handle }) {
  const named = sources.filter((s) => s.name === title);
  const own = handle ? named.filter((s) => s.id.split(':')[1] === String(handle)) : [];
  if (own.length > 1) return { status: 'ambiguous' };
  return own.length ? { source: own[0] } : { status: 'not-found' };
}

/**
 * Taille d'image à demander. Electron étire l'image jusqu'à elle : une fenêtre plus petite que l'écran serait lue floue,
 * et ses cases trop petites passeraient pour lisibles. D'où la taille de la fenêtre, ou celle de l'écran si elle est inconnue.
 */
function imageSize(screen, own) {
  const { size, scaleFactor } = screen.getPrimaryDisplay();
  const known = own?.[0] >= 320 && own[1] >= 200;
  const [width, height] = known ? own : [size.width * scaleFactor, size.height * scaleFactor];
  const ratio = Math.min(1, MAX_SIDE / width);
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

function readWindow(electron, target) {
  const { session: own = session } = target;
  return Promise.race([own.stopped, read(electron, target, own)]);
}

async function read({ desktopCapturer, nativeImage, screen }, target, own) {
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: imageSize(screen, target.size) });
  if (own !== session) return own.stopped;
  const { source, status } = pickSource(sources, target);
  // La fenêtre existe (voir pickWindow) mais Windows n'en donne pas d'image : elle est réduite
  if (!source) return { status: status === 'not-found' && target.handle ? 'blank' : status };
  if (source.thumbnail.isEmpty()) return { status: 'not-found' };
  const identity = `${target.id}|${source.id}|${target.title}`;
  if (identity !== lastWindow || target.fresh) lastProbe = null;
  lastWindow = identity;

  const probe = probeOf(source.thumbnail);
  if (isBlank(probe)) return { status: 'blank' };
  if (isSame(lastProbe, probe)) return { status: 'unchanged' };

  const engines = await getWorkers();
  const lines = await recognize(prepare(nativeImage, source.thumbnail), engines);
  const { grids: found, tooSmall } = await readGrids(nativeImage, source.thumbnail, engines);
  if (own !== session) return own.stopped;
  const factor = zoomOf(source.thumbnail.getSize().height);
  const grids = found.map(({ area, ...grid }) => ({ ...grid, area: Object.fromEntries(Object.entries(area).map(([side, at]) => [side, at * factor])) }));
  lastProbe = probe;
  const [bitmap, shape] = [source.thumbnail.toBitmap(), source.thumbnail.getSize()];
  const questTab = readQuestTab(lines, bitmap, shape, factor);
  for (const line of lines) if (line.text.length > 3 && isTicked(line, bitmap, shape, factor)) line.ticked = true;
  return { status: 'read', lines, grids, tooSmall, questTab };
}

module.exports = { captureSession, imageSize, isTicked, pickSource, pickWindow, readQuestTab, readWindow, stopCapture, toLines, isSame, isBlank, localContrast };
