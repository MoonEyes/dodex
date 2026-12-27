// Panneaux de la fausse fenêtre Dofus et valeurs attendues. Les icônes sont dessinées ici : aucune image du jeu.
const catalog = require('../../src/data/captureCatalog.json');

const QUESTS = catalog.quests.filter((_, i) => i % 83 === 5).slice(0, 12);
const QUANTITIES = [1, 7, 42, 1, 318, 1250, 3, 1, 96, 14, 5, 1, 870, 28, 1, 6, 2045, 1, 39, 100, 1, 8, 64, 512, 1, 73, 1, 9, 20, 1384];
const page = (body) => `<meta charset="utf-8"><body style="margin:0;background:#3d4a35;color:#fff;font:15px Arial">
  <div style="position:absolute;left:380px;top:24px;width:420px;height:600px;background:#262a24;border:2px solid #111;border-radius:8px">${body}</div>
  <i id="tick" style="position:absolute;left:20px;top:20px;width:40px;height:40px"></i><input autofocus style="position:absolute;left:20px;top:560px;width:300px;font:16px Arial">
  <script>const box = document.querySelector('input'); box.focus(); box.addEventListener('input', () => console.log('SAISIE ' + box.value));
  let n = 0; setInterval(() => { tick.style.background = n++ % 2 ? '#fff' : '#000'; }, 300);
  document.querySelectorAll('canvas').forEach((c, k) => { const g = c.getContext('2d'); let s = k * 7919 + 13; const r = (m) => (s = (s * 48271) % 2147483647) % m;
    for (let i = 0; i < 6; i++) { g.fillStyle = 'hsl(' + r(360) + ',' + (40 + r(50)) + '%,' + (30 + r(40)) + '%)'; g.beginPath(); g.ellipse(14 + r(28), 18 + r(24), 5 + r(12), 5 + r(12), r(3), 0, 7); g.fill(); } })</script>`;
const heading = (title) => `<h1 style="margin:0;padding:8px;text-align:center;font-size:19px;background:#4a4a72">${title}</h1>`;

const pages = {
  perso: (name, level) => page(`${heading(name)}<p style="padding:10px 20px;font-size:18px">Niveau ${level}</p>`),
  quetes: () => page(`${heading('Quêtes')}<p style="padding:0 20px;color:#a9b18f">En cours &nbsp; &nbsp; &nbsp; Terminées</p>${QUESTS.map(([, name]) => `<div style="padding:0 20px;height:36px">${name}</div>`).join('')}`),
  inventaire: () => page(`${heading('Inventaire')}<div style="position:absolute;left:24px;top:90px;display:grid;grid-template-columns:repeat(5,62px);gap:6px">${QUANTITIES.map((q) => `<div style="position:relative;width:60px;height:60px;border:1px solid #6d745f;background:#1b1e19"><canvas width="56" height="56" style="margin:2px"></canvas>${q > 1 ? `<b style="position:absolute;left:3px;top:1px;font:14px Arial;-webkit-text-stroke:2px #000;paint-order:stroke fill">${q}</b>` : ''}</div>`).join('')}</div>
    <div style="position:absolute;right:40px;top:540px;font-size:18px">12 345 678 k</div>`),
};

module.exports = { QUANTITIES, QUESTS, pages };
