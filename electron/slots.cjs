// Repère une grille de cases carrées (banque, inventaire) dans une image et résume chaque icône en empreinte.
// Calcul pur sur des pixels BGRA : rien n'est téléchargé et aucune icône du jeu n'est fournie avec DODEX.

const MIN_SIDE = 26;
const MAX_SIDE = 150;
const MIN_CELLS = 8;
const MAX_GRIDS = 3;
const SURE_DIGIT = 0.86;
// Tant qu'un des dix chiffres est inconnu, son sosie (1 pour 7, 3 pour 8) peut passer pour lui : exiger davantage
const SURE_AMONG_FEW = 0.93;
const MAYBE_DIGIT = 0.45;
const BLOCKS = 10;
const FINE_BLOCKS = 8;
// Haut de la case où s'affiche la quantité, et largeur de la fenêtre en rayons de l'icône
const QUANTITY = 0.25;
const REACH = 4.4;
// Moyennes de couleur du garde-fou : colonnes, rangées, et marge sur les côtés de la case
const PLAIN_COLUMNS = 8;
const PLAIN_ROWS = 6;
const PLAIN_MARGIN = 0.08;
// En dessous, les chiffres sont trop petits pour être lus sans erreur
const READABLE_SIDE = 48;

function toGrey(pixels, count) {
  const grey = new Int16Array(count);
  for (let i = 0; i < count; i += 1) grey[i] = (pixels[i * 4] * 29 + pixels[i * 4 + 1] * 150 + pixels[i * 4 + 2] * 77) >> 8;
  return grey;
}

/** Bords droits de la taille d'une case. `across` et `along` sont les pas mémoire perpendiculaire et parallèle au bord. */
function findEdges(grey, lanes, length, across, along, contrast) {
  const edges = [];
  for (let lane = 1; lane < lanes - 1; lane += 1) {
    let start = 0;
    let sign = 0;
    let gap = 0;
    for (let i = 0; i <= length; i += 1) {
      let s = 0;
      if (i < length) {
        const p = lane * across + i * along;
        const d = grey[p + across] - grey[p - across];
        s = d > contrast ? 1 : d < -contrast ? -1 : 0;
      }
      if (sign && s === sign) { gap = 0; continue; }
      // Un reflet peut interrompre le bord sur un ou deux points
      if (sign && i < length && gap < 2) { gap += 1; continue; }
      const to = i - gap;
      if (sign && to - start >= MIN_SIDE * 0.7 && to - start <= MAX_SIDE) edges.push({ lane, from: start, to });
      sign = s;
      start = i;
      gap = 0;
    }
  }
  return edges;
}

/** Deux bords parallèles face à face, écartés d'environ leur longueur, forment une case. */
function pairEdges(edges) {
  const squares = [];
  for (let i = 0; i < edges.length; i += 1) {
    const a = edges[i];
    const long = a.to - a.from;
    for (let j = i + 1; j < edges.length && edges[j].lane - a.lane <= long * 1.45; j += 1) {
      const b = edges[j];
      const side = b.lane - a.lane;
      if (side < MIN_SIDE || side < long * 0.85) continue;
      if (Math.abs(b.from - a.from) > 3 || Math.abs(b.to - a.to) > 3) continue;
      squares.push({ lane: a.lane, mid: (a.from + a.to) / 2, side });
    }
  }
  return squares;
}

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Regroupe les positions proches ; renvoie la moyenne de chaque groupe et son effectif. */
function cluster(values, tolerance) {
  const groups = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    const g = groups[groups.length - 1];
    if (g && v - g.last <= tolerance) { g.sum += v; g.n += 1; g.last = v; } else groups.push({ sum: v, n: 1, last: v });
  }
  return groups.map((g) => ({ at: g.sum / g.n, n: g.n }));
}

/** Plus longue suite de positions régulièrement espacées d'un peu plus d'un côté. */
function regular(positions, side) {
  let best = null;
  for (let i = 0; i < positions.length; i += 1) for (let j = i + 1; j < positions.length; j += 1) {
    const pitch = positions[j] - positions[i];
    if (pitch < side * 0.97 || pitch > side * 1.4) continue;
    const at = (k) => positions.find((p) => Math.abs(p - (positions[i] + k * pitch)) <= side * 0.06);
    let last = 1;
    let end = positions[j];
    // Une colonne entière d'icônes débordantes peut manquer
    for (let k = 2; k <= last + 2; k += 1) {
      const p = at(k);
      if (p !== undefined) { last = k; end = p; }
    }
    if (!best || last > best.last) best = { last, start: positions[i], pitch: (end - positions[i]) / last };
  }
  return best && { start: best.start, pitch: best.pitch, count: best.last + 1 };
}

/** @returns {{x:number,y:number,side:number,columns:number,rows:number,cells:{x:number,y:number}[]}|null} */
const findGrid = (pixels, width, height) => findGrids(pixels, width, height)[0] ?? null;

/** Les grilles visibles, la plus complète d'abord. Un coffre ouvert en montre deux : le sien et celle du sac. */
function findGrids(pixels, width, height) {
  const grey = toGrey(pixels, width * height);
  // Cadres nets, puis cadres adoucis par une mise à l'échelle : garder la grille la plus complète
  const views = [5, 3].map((contrast) => {
    const upright = findEdges(grey, width, height, 1, width, contrast);
    const level = findEdges(grey, height, width, width, 1, contrast);
    const squares = [
      ...pairEdges(upright).map((s) => ({ cx: s.lane + s.side / 2, cy: s.mid, side: s.side })),
      ...pairEdges(level).map((s) => ({ cx: s.mid, cy: s.lane + s.side / 2, side: s.side })),
    ];
    return { upright, level, squares };
  });
  const grids = [];
  while (grids.length < MAX_GRIDS) {
    const next = views.map((view) => gridAt(view, width, height, grids[0]?.side))
      .reduce((a, b) => (b && (!a || b.cells.length > a.cells.length) ? b : a));
    if (!next) break;
    grids.push(next);
    const [first, last] = [next.cells[0], next.cells[next.cells.length - 1]];
    const free = (s) => s.cx < first.x || s.cx > last.x + next.side || s.cy < first.y - next.side || s.cy > last.y + next.side * 2;
    for (const view of views) view.squares = view.squares.filter(free);
  }
  return grids;
}

/** `like` : le jeu dessine toutes ses cases à la même taille, le reste (équipement, menus) n'est pas un coffre. */
function gridAt({ upright, level, squares }, width, height, like) {
  let best = null;
  for (let size = MIN_SIDE; size <= MAX_SIDE; size += Math.max(1, Math.round(size * 0.04))) {
    if (like && Math.abs(size - like) > like * 0.08) continue;
    const same = squares.filter((s) => Math.abs(s.side - size) <= Math.max(1.5, size * 0.05));
    // Le même carré est vu par plusieurs bords voisins : n'en garder qu'un
    const found = new Map();
    for (const s of same) {
      const step = size / 4;
      const key = `${Math.round(s.cx / step)}:${Math.round(s.cy / step)}`;
      const g = found.get(key) ?? { cx: 0, cy: 0, side: 0, n: 0 };
      found.set(key, { cx: g.cx + s.cx, cy: g.cy + s.cy, side: g.side + s.side, n: g.n + 1 });
    }
    const spots = [...found.values()].map((g) => ({ cx: g.cx / g.n, cy: g.cy / g.n, side: g.side / g.n }));
    if (spots.length < MIN_CELLS) continue;
    const side = median(spots.map((s) => s.side));
    const columns = regular(cluster(spots.map((s) => s.cx), side * 0.1).filter((c) => c.n > 1).map((c) => c.at), side);
    const rows = regular(cluster(spots.map((s) => s.cy), side * 0.1).filter((c) => c.n > 1).map((c) => c.at), side);
    if (!columns || !rows || columns.count < 3 || rows.count < 2) continue;
    if (Math.abs(columns.pitch - rows.pitch) > side * 0.12) continue;
    const seen = new Set();
    for (const s of spots) {
      const c = Math.round((s.cx - columns.start) / columns.pitch);
      const r = Math.round((s.cy - rows.start) / rows.pitch);
      if (c < 0 || r < 0 || c >= columns.count || r >= rows.count) continue;
      if (Math.hypot(s.cx - columns.start - c * columns.pitch, s.cy - rows.start - r * rows.pitch) < side * 0.12) seen.add(`${c}:${r}`);
    }
    const total = columns.count * rows.count;
    if (seen.size < MIN_CELLS || seen.size < total * 0.4) continue;
    if (!best || seen.size > best.seen) best = { seen: seen.size, side, columns, rows };
  }
  if (!best) return null;
  const { side, columns, rows } = best;
  // Rangée ou colonne du bord dont les cadres sont en partie cachés par les quantités : compter ses côtés visibles
  const shows = (edges, lane, from) => edges.some((e) => Math.abs(e.lane - lane) <= 2.5
    && Math.min(e.to, from + side) - Math.max(e.from, from) >= side * 0.4);
  const visibleSides = (cx, cy) => {
    const x = cx - side / 2;
    const y = cy - side / 2;
    return shows(upright, x, y) + shows(upright, x + side, y) + shows(level, y, x) + shows(level, y + side, x);
  };
  const extend = (axis, other, cellAt) => {
    const full = (k) => {
      let n = 0;
      for (let i = 0; i < other.count; i += 1) n += cellAt(axis.start + k * axis.pitch, other.start + i * other.pitch);
      return n >= other.count * 4 * 0.41;
    };
    while (full(-1)) { axis.start -= axis.pitch; axis.count += 1; }
    while (full(axis.count)) axis.count += 1;
  };
  extend(columns, rows, (x, y) => visibleSides(x, y));
  extend(rows, columns, (y, x) => visibleSides(x, y));
  // Filtres au-dessus des cases, onglets à côté : alignés sur la grille, mais leurs bords ne tombent pas juste
  const trim = (axis, other, cellAt) => {
    const shown = Array.from({ length: axis.count }, (_, k) => {
      let n = 0;
      for (let i = 0; i < other.count; i += 1) n += cellAt(axis.start + k * axis.pitch, other.start + i * other.pitch);
      return n / (other.count * 4);
    });
    const least = Math.min(0.57, median(shown) * 0.62);
    while (shown.length > 2 && shown[0] < least) { shown.shift(); axis.start += axis.pitch; axis.count -= 1; }
    // Dernière rangée entamée : seules ses premières cases existent
    const begun = (k) => cellAt(axis.start + k * axis.pitch, other.start) === 4;
    while (shown.length > 2 && shown[shown.length - 1] < least && !begun(axis.count - 1)) { shown.pop(); axis.count -= 1; }
  };
  trim(rows, columns, (y, x) => visibleSides(x, y));
  trim(columns, rows, (x, y) => visibleSides(x, y));
  const cells = [];
  for (let r = 0; r < rows.count; r += 1) for (let c = 0; c < columns.count; c += 1) {
    const x = Math.round(columns.start + c * columns.pitch - side / 2);
    const y = Math.round(rows.start + r * rows.pitch - side / 2);
    if (x >= 0 && y >= 0 && x + side <= width && y + side <= height) cells.push({ x, y, rank: r * columns.count + c });
  }
  return { side: Math.floor(side), columns: columns.count, rows: rows.count, cells };
}

/** Fond de la case, estimé sur son pourtour. */
function backOf(pixels, width, cell, side, inset) {
  const ring = [[], [], []];
  for (let k = inset; k < side - inset; k += 1) {
    for (const [x, y] of [[k, inset], [k, side - inset - 1], [inset, k], [side - inset - 1, k]]) {
      const p = ((cell.y + y) * width + cell.x + x) * 4;
      for (let c = 0; c < 3; c += 1) ring[c].push(pixels[p + c]);
    }
  }
  return ring.map(median);
}

/** Répartit les parts d'icône en blocs, centrés sur `middle` et fondus entre voisins. */
function toBlocks(pixels, width, cell, inset, span, shares, blocks, step, middle) {
  const weights = (center) => Array.from({ length: span }, (_, i) => {
    const at = (i + 0.5 - center) / step + blocks / 2 - 0.5;
    const low = Math.floor(at);
    return [[low, 1 - (at - low)], [low + 1, at - low]].filter(([b, w]) => b >= 0 && b < blocks && w > 0);
  });
  const columns = weights(middle.x);
  const rows = weights(middle.y);
  const sums = new Float64Array(blocks * blocks * 4);
  const full = step * step;
  for (let y = 0; y < span; y += 1) for (let x = 0; x < span; x += 1) {
    const share = shares[y * span + x];
    if (!share) continue;
    const p = ((cell.y + inset + y) * width + cell.x + inset + x) * 4;
    for (const [by, wy] of rows[y]) for (const [bx, wx] of columns[x]) {
      const b = (by * blocks + bx) * 4;
      const w = wy * wx * share;
      sums[b] += w * 255;
      for (let c = 0; c < 3; c += 1) sums[b + 1 + c] += w * pixels[p + c];
    }
  }
  return Array.from(sums, (v) => Math.min(255, Math.round(v / full)));
}

/** Parts d'icône (0 = fond) entre les lignes `top` et le bas, hors du cadre `skip`, avec leur centre. */
function inkOf(pixels, width, cell, inset, span, back, { floor, ramp, top = 0, skip = null }) {
  const shares = new Float32Array(span * span);
  let ink = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = Math.max(0, Math.floor(top)); y < span; y += 1) {
    // La première ligne gardée ne compte que pour sa part sous la limite
    const edge = Math.min(1, y + 1 - top);
    for (let x = 0; x < span; x += 1) {
      if (skip && x + inset >= skip.x0 && x + inset <= skip.x1 && y + inset >= skip.y0 && y + inset <= skip.y1) continue;
      const p = ((cell.y + inset + y) * width + cell.x + inset + x) * 4;
      const far = Math.abs(pixels[p] - back[0]) + Math.abs(pixels[p + 1] - back[1]) + Math.abs(pixels[p + 2] - back[2]);
      const share = Math.min(1, Math.max(0, (far - floor) / ramp)) * edge;
      shares[y * span + x] = share;
      ink += share;
      sumX += share * (x + 0.5);
      sumY += share * (y + 0.5);
    }
  }
  return { shares, ink, middle: { x: sumX / ink, y: sumY / ink } };
}

/**
 * Place de la case au dixième de point, d'après son cadre : centre de gravité des variations de luminosité de part et
 * d'autre des côtés gauche, droit et bas (le haut porte la quantité). Sans cadre net, la place repérée est gardée.
 */
function frameOf(pixels, width, cell, side) {
  const height = pixels.length / 4 / width;
  const grey = (x, y) => {
    const p = (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))) * 4;
    return (pixels[p] * 29 + pixels[p + 1] * 150 + pixels[p + 2] * 77) / 256;
  };
  const [from, to] = [Math.round(side * 0.4), Math.round(side * 0.85)];
  // La place repérée est parfois rentrée de deux ou trois points : chercher surtout vers l'extérieur (`out` : -1 ou 1)
  const edge = (at, across, out) => {
    let previous = null;
    let [weight, sum] = [0, 0];
    for (let t = at - (out < 0 ? 4 : 2); t <= at + (out < 0 ? 2 : 4); t += 1) {
      let value = 0;
      for (let u = from; u < to; u += 1) value += across ? grey(cell.x + u, t) : grey(t, cell.y + u);
      value /= to - from;
      if (previous !== null) {
        const step = (value - previous) ** 2;
        weight += step;
        sum += step * t;
      }
      previous = value;
    }
    return weight ? sum / weight : at;
  };
  const left = edge(cell.x, false, -1);
  const right = edge(cell.x + side, false, 1);
  if (Math.abs(right - left - side) > 7) return { x: cell.x, y: cell.y, size: side };
  return { x: left, y: edge(cell.y + side, true, 1) - (right - left), size: right - left };
}

/**
 * Garde-fou : couleur moyenne de blocs placés par rapport à la case, sous la quantité, sans poids de contraste ni mise à
 * la taille de l'icône. Deux icônes sombres sur fond sombre, ou de tailles différentes, y restent différentes.
 */
function plainBlocks(pixels, width, cell, side) {
  const height = pixels.length / 4 / width;
  const { x, y, size } = frameOf(pixels, width, cell, side);
  const [left, top] = [x + size * PLAIN_MARGIN, y + size * QUANTITY];
  const across = (size * (1 - 2 * PLAIN_MARGIN)) / PLAIN_COLUMNS;
  const down = (size * (1 - PLAIN_MARGIN - QUANTITY)) / PLAIN_ROWS;
  const out = [];
  for (let row = 0; row < PLAIN_ROWS; row += 1) for (let column = 0; column < PLAIN_COLUMNS; column += 1) {
    const [x0, y0] = [left + column * across, top + row * down];
    const [x1, y1] = [x0 + across, y0 + down];
    const sums = [0, 0, 0];
    for (let j = Math.floor(y0); j < y1; j += 1) for (let i = Math.floor(x0); i < x1; i += 1) {
      const weight = (Math.min(j + 1, y1) - Math.max(j, y0)) * (Math.min(i + 1, x1) - Math.max(i, x0));
      const p = (Math.max(0, Math.min(height - 1, j)) * width + Math.max(0, Math.min(width - 1, i))) * 4;
      for (let c = 0; c < 3; c += 1) sums[c] += weight * pixels[p + c];
    }
    for (const sum of sums) out.push(Math.max(0, Math.min(255, Math.round(sum / (across * down)))));
  }
  return out;
}

/**
 * Empreinte d'une case, en trois parties : par bloc, la part d'icône et sa couleur. Le fond, estimé sur le pourtour,
 * compte pour zéro. `null` si la case est vide.
 * Les 400 premières valeurs sont l'ancienne empreinte : elles servent seulement à relire les réponses déjà données.
 * Les 256 suivantes servent à reconnaître : la zone de la quantité est toujours écartée, et l'icône est ramenée à la
 * même position et à la même taille, pour qu'un défilement ou une autre taille de cases ne change presque rien.
 * Les 144 dernières sont le garde-fou (`plainBlocks`) : aucun objet n'est nommé sans que lui aussi concorde.
 */
function fingerprint(pixels, width, cell, side, digits = null) {
  const inset = Math.max(2, Math.round(side * 0.07));
  const span = side - 2 * inset;
  const back = backOf(pixels, width, cell, side, inset);
  const old = inkOf(pixels, width, cell, inset, span, back, { floor: 36, ramp: 60, skip: digits });
  if (old.ink < span * span * 0.05) return null;
  const coarse = toBlocks(pixels, width, cell, inset, span, old.shares, BLOCKS, span / BLOCKS, old.middle);

  // Quantité en bas des cases : la zone fixe du haut ne la couvre pas, son cadre est écarté aussi
  const low = digits && digits.y0 > side / 2 ? digits : null;
  const { shares, ink, middle } = inkOf(pixels, width, cell, inset, span, back, { floor: 10, ramp: 240, top: side * QUANTITY - inset, skip: low });
  if (!ink) return coarse;
  let spread = 0;
  for (let y = 0; y < span; y += 1) for (let x = 0; x < span; x += 1) {
    spread += shares[y * span + x] * ((x + 0.5 - middle.x) ** 2 + (y + 0.5 - middle.y) ** 2);
  }
  // La fenêtre suit l'étendue de l'icône, pas la taille de la case
  const step = (Math.max(1, Math.sqrt(spread / ink)) * REACH) / FINE_BLOCKS;
  return coarse.concat(toBlocks(pixels, width, cell, inset, span, shares, FINE_BLOCKS, step, middle), plainBlocks(pixels, width, cell, side));
}

/**
 * Le jeu range les objets sans trou : après une rangée entière de cases vides, ce qui ressemble à une icône est
 * un texte posé sur la grille. `dim` : cases sans icône visible entre deux objets, donc des objets trop sombres.
 */
function itemCells(prints, columns) {
  let end = 0;
  for (let i = 0; i < prints.length && i - end < columns; i += 1) if (prints[i]) end = i + 1;
  return { end, dim: prints.slice(0, end).filter((p) => !p).length };
}

/** Groupes de points qui se touchent, avec leur cadre. */
function blobs(ink, width, height, floor) {
  const seen = new Uint8Array(width * height);
  const list = [];
  for (let start = 0; start < ink.length; start += 1) {
    if (ink[start] < floor || seen[start]) continue;
    const blob = { x0: width, x1: 0, y0: height, y1: 0 };
    const queue = [start];
    seen[start] = 1;
    while (queue.length) {
      const p = queue.pop();
      const x = p % width;
      const y = (p - x) / width;
      blob.x0 = Math.min(blob.x0, x); blob.x1 = Math.max(blob.x1, x);
      blob.y0 = Math.min(blob.y0, y); blob.y1 = Math.max(blob.y1, y);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        const q = ny * width + nx;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && ink[q] >= floor && !seen[q]) { seen[q] = 1; queue.push(q); }
      }
    }
    list.push(blob);
  }
  return list;
}

/**
 * Isole les chiffres blancs en haut ou en bas des cases : d'une case à l'autre, ils ont la même hauteur au même
 * endroit, contrairement aux reflets blancs des icônes. `marks` = nombre de signes, 0 si la case n'en montre aucun.
 */
function quantityStrips(pixels, width, cells, side) {
  const height = Math.round(side * 0.36);
  const read = (top, floor) => {
    const strips = cells.map((cell) => {
      const ink = new Uint8Array(side * height);
      for (let y = 0; y < height; y += 1) for (let x = 0; x < side; x += 1) {
        const p = ((cell.y + y + (top ? 0 : side - height)) * width + cell.x + x) * 4;
        ink[y * side + x] = Math.min(pixels[p], pixels[p + 1], pixels[p + 2]);
      }
      const list = blobs(ink, side, height, floor);
      const signs = list.filter((b) => {
        const h = b.y1 - b.y0 + 1;
        return h >= side * 0.1 && h <= side * 0.3 && b.x1 - b.x0 + 1 <= h * 0.9 && b.y0 > 0 && b.y1 < height - 1;
      });
      return { ink, list, signs };
    });
    // Le premier ou le dernier chiffre touche presque le coin. Une voix par case pour chaque hauteur de ligne possible
    const cornered = (b) => b.x0 < side * 0.16 || b.x1 > side * 0.84;
    const votes = new Map();
    for (const { signs } of strips) {
      for (const key of new Set(signs.filter(cornered).map((b) => `${b.y0}:${b.y1}`))) votes.set(key, (votes.get(key) ?? 0) + 1);
    }
    let best = null;
    const slack = Math.max(1, Math.round(side * 0.025));
    for (const key of votes.keys()) {
      const [y0, y1] = key.split(':').map(Number);
      const near = (b) => Math.abs(b.y0 - y0) <= slack && Math.abs(b.y1 - y1) <= slack;
      const count = strips.filter(({ signs }) => signs.some((b) => cornered(b) && near(b))).length;
      if (!best || count > best.count) best = { count, near, y0, y1 };
    }
    // Emplacement du premier chiffre, d'après les cases où il est bien vu
    const firsts = best && top ? strips.flatMap(({ signs }) => signs.filter((b) => b.x0 < side * 0.16 && best.near(b)).slice(0, 1)) : [];
    const spot = firsts.length >= 3 && {
      x0: median(firsts.map((b) => b.x0)), x1: median(firsts.map((b) => b.x1)), y0: best.y0, y1: best.y1,
    };
    // Des traits clairs à cet endroit sans chiffre reconnu : un chiffre abîmé ou collé à l'icône
    const traces = (ink) => {
      if (!spot) return false;
      let lit = 0;
      for (let y = spot.y0; y <= spot.y1; y += 1) for (let x = spot.x0; x <= spot.x1; x += 1) lit += ink[y * side + x] > 90;
      return lit >= (spot.x1 - spot.x0 + 1) * (spot.y1 - spot.y0 + 1) * 0.15;
    };
    return {
      count: best?.count ?? 0,
      list: strips.map(({ ink, list, signs }) => {
        const kept = best ? signs.filter(best.near).sort((a, b) => a.x0 - b.x0) : [];
        const digits = kept.some(cornered) ? kept : [];
        const from = digits[0];
        const to = digits[digits.length - 1];
        // Un reflet collé aux chiffres peut en avaler un : la quantité lue serait fausse
        const doubtful = (!digits.length && traces(ink)) || list.some((b) => !digits.includes(b) && b.y1 - b.y0 + 1 >= side * (digits.length ? 0.05 : 0.1) && (digits.length
          ? b.y0 < from.y1 - 1 && b.y1 > from.y0 + 1 && b.x1 >= from.x0 - side * 0.1 && b.x0 <= to.x1 + side * 0.1
          : cornered(b) && b.y0 < side * 0.2));
        const clean = new Uint8Array(side * height);
        for (const b of digits) for (let y = Math.max(0, b.y0 - 1); y <= Math.min(height - 1, b.y1 + 1); y += 1) {
          for (let x = Math.max(0, b.x0 - 1); x <= Math.min(side - 1, b.x1 + 1); x += 1) {
            clean[y * side + x] = Math.min(255, Math.max(0, (ink[y * side + x] - 70) * 1.6));
          }
        }
        const shift = top ? 0 : side - height;
        const box = digits.length ? {
          x0: from.x0 - 2, x1: Math.max(...digits.map((b) => b.x1)) + 2, y0: from.y0 + shift - 2, y1: from.y1 + shift + 2,
        } : doubtful && best?.count >= 3 ? {
          // Chiffres probables mais illisibles : ignorer quand même l'endroit où ils se trouvent
          x0: 0, x1: side * 0.62, y0: best.y0 + shift - 2, y1: best.y1 + shift + 2,
        } : null;
        return { width: side, height, marks: digits.length, doubtful, ink: clean, raw: ink, digits, spot: spot || null, box };
      }),
    };
  };
  // Seuil bas pour les chiffres fins, seuil haut quand un reflet touche les chiffres
  const [normal, bright, faint] = [115, 170, 80].map((floor) => {
    const top = read(true, floor);
    const bottom = read(false, floor);
    return bottom.count > top.count ? bottom : top;
  });
  return cells.map((_, i) => {
    const views = [normal, bright].map((p) => p.list[i]);
    const sure = views.filter((v) => v.marks > 0 && !v.doubtful).sort((a, b) => b.marks - a.marks);
    if (sure.length && side >= READABLE_SIDE) return sure[0];
    const hidden = side < READABLE_SIDE || [...views, faint.list[i]].some((v) => v.marks > 0) || views.some((v) => v.doubtful);
    return { ...views[0], marks: 0, doubtful: hidden };
  });
}

/**
 * Second lecteur de quantités, pour les chiffres collés à une icône : il compare la case aux chiffres bien lus
 * ailleurs dans le jeu, que Dofus dessine toujours pareil. Il ne répond que si un seul chiffre ressemble nettement.
 */
function createDigitReader() {
  const shapes = [];
  let place = null;
  const PER_DIGIT = 6;

  const cut = (raw, width, height, x0, y0, w, h) => {
    const box = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const [px, py] = [x0 + x, y0 + y];
      if (px >= 0 && py >= 0 && px < width && py < height) box[y * w + x] = raw[py * width + px];
    }
    return box;
  };
  const likeness = (a, b) => {
    let [ma, mb] = [0, 0];
    for (let i = 0; i < a.length; i += 1) { ma += a[i]; mb += b[i]; }
    ma /= a.length;
    mb /= a.length;
    let [ab, aa, bb] = [0, 0, 0];
    for (let i = 0; i < a.length; i += 1) {
      const [da, db] = [a[i] - ma, b[i] - mb];
      ab += da * db;
      aa += da * da;
      bb += db * db;
    }
    return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
  };
  const bestAt = (strip, xs, ys) => {
    const best = new Map();
    for (const s of shapes) for (const x of xs) for (const y of ys) {
      const like = likeness(cut(strip.raw, strip.width, strip.height, x - 1, y - 1, s.w, s.h), s.ink);
      if (like > (best.get(s.digit)?.like ?? -1)) best.set(s.digit, { digit: s.digit, like, x1: x + s.w - 3 });
    }
    return [...best.values()].sort((a, b) => b.like - a.like);
  };

  // Un chiffre jamais appris ne ressemble à rien : sans les dix, il faut que la place suivante soit vraiment vide
  const knowsAll = () => new Set(shapes.map((s) => s.digit)).size === 10;
  const isOver = (strip, x, y) => {
    if (knowsAll()) return true;
    const [w, h] = [Math.max(...shapes.map((s) => s.w)), Math.max(...shapes.map((s) => s.h))];
    return cut(strip.raw, strip.width, strip.height, x, y - 1, w, h).filter((v) => v > 110).length < w * h * 0.06;
  };

  return {
    /** Retient la forme de chiffres lus avec certitude, bien détachés de l'icône. */
    learn(strip, text) {
      if (shapes.length && shapes[0].side !== strip.width) shapes.length = 0;
      if (place && place.side !== strip.width) place = null;
      if (strip.spot && !place) place = { side: strip.width, x: strip.spot.x0, y: strip.spot.y0, gap: 2 };
      strip.digits.forEach((b, i) => {
        if (i) place = place && { ...place, gap: b.x0 - strip.digits[i - 1].x1 };
        const digit = text[i];
        if (shapes.filter((s) => s.digit === digit).length >= PER_DIGIT) return;
        const [w, h] = [b.x1 - b.x0 + 3, b.y1 - b.y0 + 3];
        shapes.push({ digit, side: strip.width, w, h, ink: cut(strip.raw, strip.width, strip.height, b.x0 - 1, b.y0 - 1, w, h) });
      });
    },
    /** Nombre lu, ou `null` au moindre doute. */
    read(strip) {
      if (!place || place.side !== strip.width || !shapes.length) return null;
      const around = (v, by) => Array.from({ length: 2 * by + 1 }, (_, i) => v - by + i);
      let text = '';
      let xs = around(place.x, 2);
      const ys = around(place.y, 1);
      while (text.length < 5) {
        const [first, second] = bestAt(strip, xs, ys);
        if (!first || first.like < MAYBE_DIGIT) {
          if (!text || !isOver(strip, xs[2], place.y)) return null;
          break;
        }
        if (first.like < (knowsAll() ? SURE_DIGIT : SURE_AMONG_FEW) || (second && first.like - second.like < 0.08)) return null;
        text += first.digit;
        xs = around(first.x1 + place.gap, 2);
      }
      return /^[1-9]\d*$/.test(text) ? Number(text) : null;
    },
  };
}

module.exports = { READABLE_SIDE, createDigitReader, findGrid, findGrids, fingerprint, itemCells, quantityStrips };
