import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from '../data/uiIcons';

export interface ShowcaseExportInput {
  characterName: string;
  className: string;
  classColor: string;
  classSymbolUrl?: string;
  level: number;
  server: string;
  buildTitle: string;
  stats: {
    pa: number;
    pm: number;
    po: number;
    crit: number;
    vit: number;
    puiss: number;
    str: number;
    int: number;
    cha: number;
    agi: number;
    doCrit: number;
    sag?: number;
    doSort?: number;
    doDist?: number;
    doMelee?: number;
    resNeutre?: number;
    resTerre?: number;
    resFeu?: number;
    resEau?: number;
    resAir?: number;
  };
  itemIcons: Array<{ name: string; iconUrl: string; exo?: string; exoColor?: string }>;
  dofusIcons: Array<{ name: string; iconUrl: string }>;
}

// Les images de la carte sont facultatives. Laisser au réseau jusqu'à huit
// secondes, puis exporter la carte avec les ressources déjà disponibles.
// Toutes les lectures sont parallèles : une seule fenêtre d'attente, pas
// huit secondes multipliées par le nombre d'icônes.
const IMAGE_DEADLINE_MS = 8_000;

function loadImgSafe(url?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    let img: HTMLImageElement;
    try {
      img = new Image();
    } catch {
      return resolve(null);
    }

    let settled = false;
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(value);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      finish(null);
      // Arrêt au mieux du chargement. Les handlers ont déjà été retirés :
      // aucun événement tardif ne peut modifier la carte ou relancer l'export.
      try {
        img.removeAttribute('src');
      } catch {
        // La ressource est déjà ignorée, même si son arrêt échoue.
      }
    }, IMAGE_DEADLINE_MS);

    try {
      img.crossOrigin = 'anonymous';
      img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Une illustration ou un canvas vivant est facultatif. Une image chargée
// mais inutilisable ne doit pas faire échouer toutes les informations utiles.
function drawOptionalImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  if (!image) return false;
  try {
    ctx.drawImage(image, x, y, w, h);
    return true;
  } catch {
    return false;
  }
}

const PNG_PREFIX = 'data:image/png;base64,';

export async function renderCharacterShowcaseDataUrl(input: ShowcaseExportInput): Promise<string | null> {
  try {
    return await renderCharacterShowcase(input);
  } catch {
    // Une carte impossible à composer ou un canvas non exportable (taint,
    // espace épuisé, contexte perdu…) ne doit pas rejeter la promesse UI.
    return null;
  }
}

async function renderCharacterShowcase(input: ShowcaseExportInput): Promise<string | null> {
  const W = 1200;
  const H = 675;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  // 1. Deep OLED Obsidian Background + Multi-layered Class & Amethyst Stage
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(255, 310, 20, 255, 315, 410);
  g1.addColorStop(0, `${input.classColor}42`);
  g1.addColorStop(0.5, `${input.classColor}14`);
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(990, 95, 10, 990, 95, 480);
  g2.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
  g2.addColorStop(0.55, 'rgba(236, 72, 153, 0.08)');
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural outer frame + top specular hairline
  roundRect(ctx, 14, 14, W - 28, H - 28, 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.075)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const topLine = ctx.createLinearGradient(110, 14, W - 110, 14);
  topLine.addColorStop(0, 'transparent');
  topLine.addColorStop(0.35, input.classColor);
  topLine.addColorStop(0.65, '#a855f7');
  topLine.addColorStop(1, 'transparent');
  ctx.fillStyle = topLine;
  ctx.fillRect(110, 14, W - 220, 2);

  // Preload ALL Official Dofus Stat Icons + Class Symbol + Brand Crest + Gear + Dofus in parallel!
  const statIconKeys = [
    'pa',
    'pm',
    'po',
    'crit',
    'vitality',
    'power',
    'strength',
    'intelligence',
    'chance',
    'agility',
    'critDamage',
    'wisdom',
    'resNeutral',
    'resEarth',
    'resFire',
    'resWater',
    'resAir',
  ] as const;

  const [statImagesArr, dodexLogoImg, classSymbolImg, loadedGear, loadedDofus] = await Promise.all([
    Promise.all(statIconKeys.map((k) => loadImgSafe(DOFUS_STAT_ICONS[k]))),
    loadImgSafe(DOFUS_UI_ICONS.dodexLogo),
    loadImgSafe(input.classSymbolUrl),
    Promise.all(input.itemIcons.slice(0, 10).map((it) => loadImgSafe(it.iconUrl))),
    Promise.all(input.dofusIcons.slice(0, 6).map((d) => loadImgSafe(d.iconUrl))),
  ]);

  const statIcons: Record<string, HTMLImageElement | null> = {};
  statIconKeys.forEach((k, i) => {
    statIcons[k] = statImagesArr[i];
  });

  // 2. Capture Live WebGL Dofus 3 Unity Character Canvas
  const liveCanvas = document.querySelector<HTMLCanvasElement>('canvas[data-dodex-unity="1"]');
  // Floor pedestal ellipse
  const floorGrad = ctx.createRadialGradient(252, 548, 10, 252, 548, 170);
  floorGrad.addColorStop(0, `${input.classColor}55`);
  floorGrad.addColorStop(0.58, 'rgba(168, 85, 247, 0.16)');
  floorGrad.addColorStop(1, 'transparent');
  ctx.save();
  ctx.scale(1, 0.26);
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.arc(252, 548 / 0.26, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (liveCanvas && liveCanvas.width > 0 && liveCanvas.height > 0) {
    const aspect = liveCanvas.width / liveCanvas.height;
    const drawH = 435;
    const drawW = drawH * aspect;
    drawOptionalImage(ctx, liveCanvas, 252 - drawW / 2, 118, drawW, drawH);
  }

  // 3. Brand Watermark (Top Left with Official DODEX Crest)
  const logoDrawn = drawOptionalImage(ctx, dodexLogoImg, 38, 34, 30, 30);
  ctx.fillStyle = '#faf9fd';
  ctx.font = '800 20px "Space Grotesk", "Inter", sans-serif';
  ctx.fillText('DODEX', logoDrawn ? 76 : 42, 56);
  roundRect(ctx, logoDrawn ? 156 : 122, 40, 74, 20, 6);
  ctx.fillStyle = 'rgba(168, 85, 247, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#e9d5ff';
  ctx.font = '800 10px "Inter", sans-serif';
  ctx.fillText('UNITY 3.0', logoDrawn ? 166 : 132, 54);

  // Subtle vertical separator between stage & build sheet
  const vSep = ctx.createLinearGradient(0, 60, 0, H - 60);
  vSep.addColorStop(0, 'transparent');
  vSep.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  vSep.addColorStop(1, 'transparent');
  ctx.fillStyle = vSep;
  ctx.fillRect(486, 60, 1, H - 120);

  // 4. Right Column: Identity Header with Official Class Symbol
  const rx = 516;
  if (classSymbolImg) {
    roundRect(ctx, rx, 44, 48, 48, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = `${input.classColor}66`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawOptionalImage(ctx, classSymbolImg, rx + 7, 51, 34, 34);
  }

  const headTextX = classSymbolImg ? rx + 62 : rx;
  ctx.fillStyle = input.classColor;
  ctx.font = '800 12.5px "Inter", sans-serif';
  ctx.fillText(`${input.className.toUpperCase()}  ·  NIV. ${input.level}  ·  ${input.server.toUpperCase()}`, headTextX, 62);

  ctx.fillStyle = '#faf9fd';
  ctx.font = '800 34px "Space Grotesk", "Inter", sans-serif';
  ctx.fillText(input.characterName.slice(0, 24), headTextX, 96);

  ctx.fillStyle = '#a2a1b6';
  ctx.font = '600 14.5px "Inter", sans-serif';
  ctx.fillText(input.buildTitle.slice(0, 56), rx, 122);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.075)';
  ctx.fillRect(rx, 136, 640, 1);

  // 5. 4 Hero Stat Gems (PA / PM / PO / CRIT) with OFFICIAL DOFUS STAT ICONS!
  const heroStats = [
    { label: 'PA', val: String(input.stats.pa), color: '#60a5fa', icon: statIcons.pa },
    { label: 'PM', val: String(input.stats.pm), color: '#4ade80', icon: statIcons.pm },
    { label: 'PO', val: `+${input.stats.po}`, color: '#e5b454', icon: statIcons.po },
    { label: 'CRIT', val: `${input.stats.crit}%`, color: '#c084fc', icon: statIcons.crit },
  ];
  heroStats.forEach((st, i) => {
    const bx = rx + i * 162;
    const by = 152;
    roundRect(ctx, bx, by, 152, 68, 12);
    const bgG = ctx.createLinearGradient(bx, by, bx, by + 68);
    bgG.addColorStop(0, `${st.color}18`);
    bgG.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.fillStyle = bgG;
    ctx.fill();
    ctx.strokeStyle = `${st.color}55`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const iconDrawn = drawOptionalImage(ctx, st.icon, bx + 13, by + 11, 18, 18);
    ctx.fillStyle = st.color;
    ctx.font = '800 11.5px "Inter", sans-serif';
    ctx.fillText(st.label, bx + (iconDrawn ? 37 : 14), by + 25);

    ctx.fillStyle = '#faf9fd';
    ctx.font = '800 26px "Space Grotesk", "Inter", sans-serif';
    ctx.fillText(st.val, bx + 14, by + 56);
  });

  // 6. Core Combat & Elemental Stats Grid (8 stats with OFFICIAL DOFUS ICONS!)
  const subStats = [
    { label: 'Vitalité', val: input.stats.vit.toLocaleString('fr-FR'), icon: statIcons.vitality, c: '#f43f5e' },
    { label: 'Puissance', val: String(input.stats.puiss), icon: statIcons.power, c: '#a855f7' },
    { label: 'Do Crit', val: `+${input.stats.doCrit}`, icon: statIcons.critDamage, c: '#fb7185' },
    { label: 'Sagesse', val: String(input.stats.sag ?? 100), icon: statIcons.wisdom, c: '#c084fc' },
    { label: 'Force', val: String(input.stats.str), icon: statIcons.strength, c: '#d97706' },
    { label: 'Intel', val: String(input.stats.int), icon: statIcons.intelligence, c: '#ef4444' },
    { label: 'Chance', val: String(input.stats.cha), icon: statIcons.chance, c: '#38bdf8' },
    { label: 'Agilité', val: String(input.stats.agi), icon: statIcons.agility, c: '#22c55e' },
  ];
  subStats.forEach((st, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const bx = rx + col * 162;
    const by = 232 + row * 44;
    roundRect(ctx, bx, by, 152, 36, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.028)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.065)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!drawOptionalImage(ctx, st.icon, bx + 9, by + 9, 18, 18)) {
      ctx.fillStyle = st.c;
      ctx.beginPath();
      ctx.arc(bx + 16, by + 18, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#a2a1b6';
    ctx.font = '600 11.5px "Inter", sans-serif';
    ctx.fillText(st.label, bx + 32, by + 22);

    ctx.fillStyle = '#faf9fd';
    ctx.font = '800 13.5px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(st.val, bx + 143, by + 22);
    ctx.textAlign = 'left';
  });

  // 7. 5-Element Resistance Bar with OFFICIAL DOFUS RESISTANCE SHIELDS!
  const resList = [
    { label: 'Neutre', val: input.stats.resNeutre ?? 0, icon: statIcons.resNeutral, c: '#a1a1aa' },
    { label: 'Terre', val: input.stats.resTerre ?? 0, icon: statIcons.resEarth, c: '#d97706' },
    { label: 'Feu', val: input.stats.resFeu ?? 0, icon: statIcons.resFire, c: '#ef4444' },
    { label: 'Eau', val: input.stats.resEau ?? 0, icon: statIcons.resWater, c: '#38bdf8' },
    { label: 'Air', val: input.stats.resAir ?? 0, icon: statIcons.resAir, c: '#22c55e' },
  ];
  resList.forEach((r, i) => {
    const bx = rx + i * 129;
    const by = 328;
    roundRect(ctx, bx, by, 121, 34, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawOptionalImage(ctx, r.icon, bx + 10, by + 8, 18, 18);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 10.5px "Inter", sans-serif';
    ctx.fillText(r.label, bx + 33, by + 21);

    ctx.fillStyle = '#faf9fd';
    ctx.font = '800 13px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${r.val}%`, bx + 112, by + 21);
    ctx.textAlign = 'left';
  });

  // 8. Equipped Items (10 slots) & 6 Dofus Icons
  ctx.fillStyle = '#717184';
  ctx.font = '800 10.5px "Inter", sans-serif';
  ctx.fillText('ÉQUIPEMENTS DU BUILD', rx, 390);

  input.itemIcons.slice(0, 10).forEach((it, i) => {
    const bx = rx + i * 64;
    const by = 402;
    roundRect(ctx, bx, by, 56, 56, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.036)';
    ctx.fill();
    ctx.strokeStyle = it.exo ? `${it.exoColor || '#a855f7'}77` : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const img = loadedGear[i];
    drawOptionalImage(ctx, img, bx + 7, by + 7, 42, 42);
    if (it.exo) {
      roundRect(ctx, bx + 20, by - 5, 38, 15, 4);
      ctx.fillStyle = it.exoColor || '#a855f7';
      ctx.fill();
      ctx.fillStyle = '#09090d';
      ctx.font = '800 8.5px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(it.exo.slice(0, 5), bx + 39, by + 6);
      ctx.textAlign = 'left';
    }
  });

  ctx.fillStyle = '#717184';
  ctx.font = '800 10.5px "Inter", sans-serif';
  ctx.fillText('DOFUS & TROPHÉES', rx, 488);

  input.dofusIcons.slice(0, 6).forEach((_d, i) => {
    const bx = rx + i * 64;
    const by = 500;
    roundRect(ctx, bx, by, 56, 56, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.036)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,85,247,0.34)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const img = loadedDofus[i];
    drawOptionalImage(ctx, img, bx + 8, by + 8, 40, 40);
  });

  // Optional % Do Sorts / Distance / Mêlée mini badges on the right of Dofus row
  const dmgPills = [
    { label: '% Do Sorts', val: input.stats.doSort ?? 0, c: '#a855f7' },
    { label: '% Distance', val: input.stats.doDist ?? 0, c: '#38bdf8' },
    { label: '% Mêlée', val: input.stats.doMelee ?? 0, c: '#f97316' },
  ];
  dmgPills.forEach((p, idx) => {
    const bx = rx + 396;
    const by = 500 + idx * 20;
    ctx.fillStyle = '#717184';
    ctx.font = '600 10.5px "Inter", sans-serif';
    ctx.fillText(p.label, bx, by + 12);
    ctx.fillStyle = p.val > 0 ? p.c : '#a1a1b5';
    ctx.font = '800 11.5px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`+${p.val}%`, rx + 636, by + 12);
    ctx.textAlign = 'left';
  });

  // Footer Signature
  ctx.fillStyle = '#66657a';
  ctx.font = '600 12px "Inter", sans-serif';
  ctx.fillText('Généré avec DODEX · Compagnon Dofus 3 Unity · haylowof-pixel.github.io/dodex', rx, 616);

  const dataUrl = out.toDataURL('image/png');
  return typeof dataUrl === 'string' && dataUrl.startsWith(PNG_PREFIX) && dataUrl.length > PNG_PREFIX.length
    ? dataUrl : null;
}

export async function exportCharacterShowcasePng(input: ShowcaseExportInput): Promise<boolean> {
  let a: HTMLAnchorElement | null = null;
  let attachmentAttempted = false;
  try {
    const dataUrl = await renderCharacterShowcaseDataUrl(input);
    if (!dataUrl) return false;
    a = document.createElement('a');
    const safeName = input.characterName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'DODEX_Perso';
    a.href = dataUrl;
    a.download = `DODEX-${safeName}-Niv${input.level}.png`;
    attachmentAttempted = true;
    document.body.appendChild(a);
    a.click();
    return true;
  } catch {
    return false;
  } finally {
    if (a && attachmentAttempted) {
      // Même si appendChild ou click échoue après avoir inséré le lien.
      try {
        document.body.removeChild(a);
      } catch {
        // Le lien peut avoir été retiré par le navigateur entre-temps.
      }
    }
  }
}
