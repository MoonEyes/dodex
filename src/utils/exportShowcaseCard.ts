export interface ShowcaseExportInput {
  characterName: string;
  className: string;
  classColor: string;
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
  };
  itemIcons: Array<{ name: string; iconUrl: string; exo?: string }>;
  dofusIcons: Array<{ name: string; iconUrl: string }>;
}

function loadImgSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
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

export async function exportCharacterShowcasePng(input: ShowcaseExportInput): Promise<boolean> {
  const W = 1200;
  const H = 675;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d');
  if (!ctx) return false;

  // 1. Deep OLED Obsidian Background + Class-Colored Radial Stage
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(280, 290, 20, 280, 310, 420);
  g1.addColorStop(0, `${input.classColor}40`);
  g1.addColorStop(0.55, `${input.classColor}12`);
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(980, 120, 10, 980, 120, 460);
  g2.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
  g2.addColorStop(0.6, 'rgba(236, 72, 153, 0.08)');
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Subtle top specular hairline
  const topLine = ctx.createLinearGradient(120, 0, W - 120, 0);
  topLine.addColorStop(0, 'transparent');
  topLine.addColorStop(0.35, input.classColor);
  topLine.addColorStop(0.65, '#a855f7');
  topLine.addColorStop(1, 'transparent');
  ctx.fillStyle = topLine;
  ctx.fillRect(0, 0, W, 2);

  // 2. Capture Live WebGL Dofus 3 Unity Character Canvas
  const liveCanvas = document.querySelector<HTMLCanvasElement>('canvas[data-dodex-unity="1"]');
  if (liveCanvas && liveCanvas.width > 0 && liveCanvas.height > 0) {
    // Floor reflection ellipse
    const floorGrad = ctx.createRadialGradient(265, 540, 12, 265, 540, 165);
    floorGrad.addColorStop(0, `${input.classColor}55`);
    floorGrad.addColorStop(0.6, 'rgba(168, 85, 247, 0.16)');
    floorGrad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.scale(1, 0.28);
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.arc(265, 540 / 0.28, 165, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const aspect = liveCanvas.width / liveCanvas.height;
    const drawH = 440;
    const drawW = drawH * aspect;
    ctx.drawImage(liveCanvas, 265 - drawW / 2, 118, drawW, drawH);
  }

  // 3. Brand Watermark (Top Left)
  ctx.fillStyle = '#faf9fd';
  ctx.font = '800 22px "Space Grotesk", "Inter", sans-serif';
  ctx.fillText('DODEX', 44, 52);
  ctx.fillStyle = '#a855f7';
  ctx.font = '800 11px "Inter", sans-serif';
  ctx.fillText('UNITY 3.0', 132, 50);

  // 4. Right Column: Identity Header
  const rx = 520;
  ctx.fillStyle = input.classColor;
  ctx.font = '800 13px "Inter", sans-serif';
  ctx.fillText(`${input.className.toUpperCase()}  ·  NIV. ${input.level}  ·  ${input.server.toUpperCase()}`, rx, 76);

  ctx.fillStyle = '#faf9fd';
  ctx.font = '800 42px "Inter", sans-serif';
  ctx.fillText(input.characterName, rx, 124);

  ctx.fillStyle = '#a2a1b6';
  ctx.font = '600 16px "Inter", sans-serif';
  ctx.fillText(input.buildTitle.slice(0, 52), rx, 154);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(rx, 174, 632, 1);

  // 5. 4 Hero Stat Gems (PA / PM / PO / CRIT)
  const heroStats = [
    { label: 'PA', val: String(input.stats.pa), color: '#60a5fa' },
    { label: 'PM', val: String(input.stats.pm), color: '#4ade80' },
    { label: 'PO', val: `+${input.stats.po}`, color: '#e5b454' },
    { label: 'CRIT', val: `${input.stats.crit}%`, color: '#c084fc' },
  ];
  heroStats.forEach((st, i) => {
    const bx = rx + i * 160;
    const by = 196;
    roundRect(ctx, bx, by, 148, 76, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.strokeStyle = `${st.color}55`;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = st.color;
    ctx.font = '700 12px "Inter", sans-serif';
    ctx.fillText(st.label, bx + 16, by + 26);

    ctx.fillStyle = '#faf9fd';
    ctx.font = '800 28px "Inter", sans-serif';
    ctx.fillText(st.val, bx + 16, by + 60);
  });

  // 6. Core Combat Stats Grid
  const subStats = [
    { label: 'Vitalité', val: input.stats.vit.toLocaleString('fr-FR'), c: '#ec4899' },
    { label: 'Puissance', val: String(input.stats.puiss), c: '#a855f7' },
    { label: 'Force', val: String(input.stats.str), c: '#d97706' },
    { label: 'Intelligence', val: String(input.stats.int), c: '#ef4444' },
    { label: 'Chance', val: String(input.stats.cha), c: '#38bdf8' },
    { label: 'Agilité', val: String(input.stats.agi), c: '#22c55e' },
  ];
  subStats.forEach((st, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const bx = rx + col * 214;
    const by = 290 + row * 50;
    roundRect(ctx, bx, by, 202, 40, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.028)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = st.c;
    ctx.beginPath();
    ctx.arc(bx + 14, by + 20, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#a2a1b6';
    ctx.font = '600 13px "Inter", sans-serif';
    ctx.fillText(st.label, bx + 26, by + 25);

    ctx.fillStyle = '#faf9fd';
    ctx.font = '800 15px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(st.val, bx + 188, by + 25);
    ctx.textAlign = 'left';
  });

  // 7. Equipped Items & 6 Dofus Icons
  const [loadedGear, loadedDofus] = await Promise.all([
    Promise.all(input.itemIcons.slice(0, 10).map((it) => loadImgSafe(it.iconUrl))),
    Promise.all(input.dofusIcons.slice(0, 6).map((d) => loadImgSafe(d.iconUrl))),
  ]);

  ctx.fillStyle = '#66657a';
  ctx.font = '800 11px "Inter", sans-serif';
  ctx.fillText('ÉQUIPEMENT', rx, 418);

  input.itemIcons.slice(0, 10).forEach((it, i) => {
    const bx = rx + i * 64;
    const by = 430;
    roundRect(ctx, bx, by, 56, 56, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const img = loadedGear[i];
    if (img) ctx.drawImage(img, bx + 7, by + 7, 42, 42);
    if (it.exo) {
      roundRect(ctx, bx + 24, by - 4, 34, 15, 4);
      ctx.fillStyle = '#a855f7';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 9px "Inter", sans-serif';
      ctx.fillText(it.exo.slice(0, 5), bx + 27, by + 7);
    }
  });

  ctx.fillStyle = '#66657a';
  ctx.font = '800 11px "Inter", sans-serif';
  ctx.fillText('DOFUS & TROPHÉES', rx, 518);

  input.dofusIcons.slice(0, 6).forEach((_d, i) => {
    const bx = rx + i * 64;
    const by = 530;
    roundRect(ctx, bx, by, 56, 56, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,85,247,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const img = loadedDofus[i];
    if (img) ctx.drawImage(img, bx + 8, by + 8, 40, 40);
  });

  // Footer Signature
  ctx.fillStyle = '#52525b';
  ctx.font = '600 12px "Inter", sans-serif';
  ctx.fillText('Généré avec DODEX · Compagnon Dofus 3 Unity', rx, 636);

  // Trigger clean PNG download
  const dataUrl = out.toDataURL('image/png');
  const a = document.createElement('a');
  const safeName = input.characterName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'DODEX_Perso';
  a.href = dataUrl;
  a.download = `DODEX-${safeName}-Niv${input.level}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
