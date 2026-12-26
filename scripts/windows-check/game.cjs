// Fausse fenêtre Dofus : titre et niveau en arguments. Affiche le panneau demandé par app.cjs et répète ce qui est tapé.
const { app, BrowserWindow, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pages } = require('./panels.cjs');

const [title, level] = process.argv.slice(-2);
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ x: 0, y: 0, width: 1180, height: 680, title, autoHideMenuBar: true });
  // Windows oublie parfois d'agrandir la fenêtre quand l'échelle change : ses dernières cases seraient coupées
  screen.on('display-metrics-changed', () => win.setSize(1180, 680));
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('console-message', (_e, _level, message) => console.log(message));
  const show = (name) => win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(pages[name](title.split(' - ')[0], level))}`);
  await show('perso');
  console.log('PRET');
  if (level !== '187') return;
  const order = path.join(process.env.DODEX_CHECK_OUT, 'page.txt');
  let last = '';
  setInterval(() => {
    const wanted = fs.existsSync(order) ? fs.readFileSync(order, 'utf8') : '';
    if (!wanted || wanted === last) return;
    last = wanted;
    if (wanted === 'reduire') win.minimize();
    else if (wanted === 'agrandir') win.restore();
    else show(wanted);
  }, 200);
});
