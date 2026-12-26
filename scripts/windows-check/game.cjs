// Fausse fenêtre Dofus : titre et niveau en arguments. Affiche ce qui est tapé, pour vérifier /travel.
const { app, BrowserWindow } = require('electron');
const [title, level] = process.argv.slice(-2);
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ x: 0, y: 0, width: 1400, height: 860, title, autoHideMenuBar: true });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('console-message', (_e, _level, message) => console.log(message));
  const name = title.split(' - ')[0];
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<body style="margin:0;background:#262a24;color:#fff;font:22px Arial">
    <div style="margin:60px auto;width:600px;background:#33382f;padding:20px"><h1 style="font-size:28px">${name}</h1><p>Niveau ${level}</p>
    <input autofocus style="font:20px Arial;width:500px"><p id="tick" style="color:#555">.</p></div>
    <script>document.querySelector('input').addEventListener('input', (e) => console.log('SAISIE ' + e.target.value));
    document.querySelector('input').focus();
    let n = 0; setInterval(() => { tick.textContent = '.'.repeat(1 + n++ % 3); }, 300)</script>`)}`);
  console.log('PRET');
});
