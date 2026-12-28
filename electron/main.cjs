const { app, BrowserWindow, ipcMain, globalShortcut, clipboard, shell, screen, net, safeStorage, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const readline = require('readline');
const { fetchDplnQuestGuide, fetchDplnDungeonGuide } = require('./dplnScraper.cjs');
const { createAiBridge, registerAiIpc } = require('./ai-bridge.cjs');
const { createAccountBridge, registerAccountIpc } = require('./account-bridge.cjs');
const { createLocalAi } = require('./local-ai.cjs');
const { createDiscordRpc } = require('./discordRpc.cjs');
const localAiCatalog = require('./local-ai-catalog.json');

const GITHUB_REPO = 'haylowof-pixel/dodex';
const GITHUB_LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
let activeUpdateRequest = null;
let activeUpdateFileStream = null;
let activeUpdateFilePath = '';
let hintBubbleWindow = null;

function openOrUpdateHintBubble(payload) {
  if (!payload || !Array.isArray(payload.images) || payload.images.length === 0) return false;
  const serialized = JSON.stringify(payload);

  if (hintBubbleWindow && !hintBubbleWindow.isDestroyed()) {
    hintBubbleWindow.webContents.executeJavaScript(`window.__updateHintBubble(${serialized})`).catch(() => {});
    if (!hintBubbleWindow.isVisible()) hintBubbleWindow.showInactive();
    hintBubbleWindow.moveTop();
    return true;
  }

  const width = 580;
  const height = 430;
  let x;
  let y;
  try {
    const parentWin = [hudWindow, mainWindow].find((w) => w && !w.isDestroyed());
    const parentBounds = parentWin ? parentWin.getBounds() : null;
    const display = parentBounds ? screen.getDisplayMatching(parentBounds) : screen.getPrimaryDisplay();
    const wa = display.workArea;
    if (parentBounds) {
      // Place cleanly beside DODEX (left if DODEX is on right half, else right)
      const preferLeft = parentBounds.x + parentBounds.width / 2 > wa.x + wa.width / 2;
      x = preferLeft ? parentBounds.x - width - 10 : parentBounds.x + parentBounds.width + 10;
      if (x < wa.x + 8 || x + width > wa.x + wa.width - 8) {
        x = Math.round(wa.x + (wa.width - width) / 2);
      }
      y = Math.max(wa.y + 12, Math.min(parentBounds.y + 30, wa.y + wa.height - height - 12));
    } else {
      x = Math.round(wa.x + (wa.width - width) / 2);
      y = Math.round(wa.y + (wa.height - height) / 2);
    }
  } catch {
    x = undefined;
    y = undefined;
  }

  hintBubbleWindow = new BrowserWindow({
    width,
    height,
    minWidth: 360,
    minHeight: 280,
    x,
    y,
    frame: false,
    transparent: true,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  hintBubbleWindow.setAlwaysOnTop(true, 'screen-saver');
  hintBubbleWindow.loadFile(path.join(__dirname, 'hintBubble.html'));
  hintBubbleWindow.webContents.once('did-finish-load', () => {
    if (!hintBubbleWindow || hintBubbleWindow.isDestroyed()) return;
    hintBubbleWindow.webContents.executeJavaScript(`window.__updateHintBubble(${serialized})`).catch(() => {});
    hintBubbleWindow.show();
  });
  hintBubbleWindow.on('closed', () => {
    hintBubbleWindow = null;
  });
  return true;
}

function parseSemver(v) {
  const clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(latest, current) {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function fetchJsonHttps(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Trop de redirections'));
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `DODEX/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 15000,
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return resolve(fetchJsonHttps(res.headers.location, redirects + 1));
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`GitHub API HTTP ${res.statusCode}`));
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Délai de connexion dépassé'));
    });
    req.on('error', reject);
  });
}

function getHotUpdateDir() {
  return path.join(app.getPath('userData'), 'hot-updates', 'active');
}

const { selectAsset, readPatch } = require('./update-policy.cjs');
let runtime = '';
try {
  runtime = fs.readFileSync(path.join(__dirname, '..', 'dist', 'runtime.txt'), 'utf8').trim();
} catch { /* Development builds without metadata use the full installer. */ }

function getEffectiveVersion() {
  const base = app.getVersion();
  const version = readPatch(getHotUpdateDir(), runtime);
  return version && isNewerVersion(version, base) ? version : base;
}

function getActiveHotUpdateIndex() {
  return getEffectiveVersion() !== app.getVersion() ? path.join(getHotUpdateDir(), 'index.html') : null;
}

let offeredUpdate;
async function checkForGitHubUpdate() {
  const currentVersion = getEffectiveVersion();
  const data = await fetchJsonHttps(GITHUB_LATEST_RELEASE_URL);
  const latestTag = String(data.tag_name || '').trim();
  const latestVersion = latestTag.replace(/^v/i, '') || currentVersion;
  const assets = Array.isArray(data.assets) ? data.assets : [];
  const { chosen, updateMode } = selectAsset(assets, latestVersion, runtime);
  if (isNewerVersion(latestVersion, currentVersion)) {
    if (!chosen) throw new Error('Aucun téléchargement compatible disponible.');
    offeredUpdate = { ...chosen, version: latestVersion };
  }

  return {
    currentVersion,
    latestVersion,
    hasUpdate: isNewerVersion(latestVersion, currentVersion),
    updateMode,
    releaseName: String(data.name || `DODEX v${latestVersion}`),
    releaseNotes: String(data.body || ''),
    releaseUrl: String(data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`),
    publishedAt: String(data.published_at || ''),
    downloadUrl: chosen ? String(chosen.browser_download_url || '') : '',
    assetName: chosen ? String(chosen.name || `DODEX-Setup-${latestVersion}.exe`) : '',
    assetSize: chosen ? Number(chosen.size || 0) : 0,
  };
}

function sendUpdateProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:progress', payload);
  }
}

function cancelActiveUpdateDownload() {
  try {
    if (activeUpdateRequest) {
      activeUpdateRequest.destroy();
      activeUpdateRequest = null;
    }
  } catch {}
  try {
    if (activeUpdateFileStream) {
      activeUpdateFileStream.close();
      activeUpdateFileStream = null;
    }
  } catch {}
  try {
    if (activeUpdateFilePath && fs.existsSync(activeUpdateFilePath)) {
      fs.unlinkSync(activeUpdateFilePath);
    }
  } catch {}
  activeUpdateFilePath = '';
}

function downloadUpdateFile(downloadUrl, assetName) {
  cancelActiveUpdateDownload();
  return new Promise((resolve, reject) => {
    const updateDir = path.join(os.tmpdir(), 'DODEX-Update');
    fs.mkdirSync(updateDir, { recursive: true });
    const safeName = path.basename(assetName || 'DODEX-Setup-Update.exe').replace(/[^a-zA-Z0-9._-]/g, '_');
    const destPath = path.join(updateDir, safeName);
    activeUpdateFilePath = destPath;

    const startGet = (url, redirects = 0) => {
      if (redirects > 6) {
        const err = new Error('Trop de redirections lors du téléchargement');
        sendUpdateProgress({ status: 'error', percent: 0, transferredBytes: 0, totalBytes: 0, speedBps: 0, error: err.message });
        return reject(err);
      }

      const client = url.startsWith('http://') ? http : https;
      const req = client.get(
        url,
        {
          headers: { 'User-Agent': `DODEX/${app.getVersion()}` },
        },
        (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            return startGet(res.headers.location, redirects + 1);
          }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            res.resume();
            const err = new Error(`Échec téléchargement HTTP ${res.statusCode}`);
            sendUpdateProgress({ status: 'error', percent: 0, transferredBytes: 0, totalBytes: 0, speedBps: 0, error: err.message });
            return reject(err);
          }

          const totalBytes = Number(res.headers['content-length'] || 0);
          let transferredBytes = 0;
          const startedAt = Date.now();
          let lastEmit = 0;

          const file = fs.createWriteStream(destPath);
          activeUpdateFileStream = file;

          res.on('data', (chunk) => {
            transferredBytes += chunk.length;
            const now = Date.now();
            if (now - lastEmit >= 160 || (totalBytes > 0 && transferredBytes >= totalBytes)) {
              lastEmit = now;
              const elapsedSec = Math.max(0.2, (now - startedAt) / 1000);
              const speedBps = Math.round(transferredBytes / elapsedSec);
              const percent = totalBytes > 0 ? Math.min(99, Math.round((transferredBytes / totalBytes) * 100)) : 0;
              sendUpdateProgress({
                status: 'downloading',
                percent,
                transferredBytes,
                totalBytes,
                speedBps,
              });
            }
          });

          res.pipe(file);

          file.on('finish', () => {
            file.close(() => {
              activeUpdateRequest = null;
              activeUpdateFileStream = null;
              sendUpdateProgress({
                status: 'ready',
                percent: 100,
                transferredBytes,
                totalBytes: totalBytes || transferredBytes,
                speedBps: 0,
                filePath: destPath,
              });
              resolve({ ok: true, filePath: destPath });
            });
          });

          file.on('error', (err) => {
            cancelActiveUpdateDownload();
            sendUpdateProgress({ status: 'error', percent: 0, transferredBytes, totalBytes, speedBps: 0, error: err.message });
            reject(err);
          });
        }
      );

      activeUpdateRequest = req;
      req.on('error', (err) => {
        if (!activeUpdateRequest) return; // cancelled cleanly
        cancelActiveUpdateDownload();
        sendUpdateProgress({ status: 'error', percent: 0, transferredBytes: 0, totalBytes: 0, speedBps: 0, error: err.message });
        reject(err);
      });
    };

    sendUpdateProgress({ status: 'downloading', percent: 0, transferredBytes: 0, totalBytes: 0, speedBps: 0 });
    startGet(downloadUrl, 0);
  });
}

let unityAssetServer = null;
let unityAssetsBaseUrl = '';

function startUnityAssetServer() {
  return new Promise((resolve) => {
    const asarCandidate = path.join(__dirname, '..', 'dist', 'd3-assets');
    const unpackedCandidate = asarCandidate.replace('app.asar', 'app.asar.unpacked');
    const rootDir = fs.existsSync(unpackedCandidate) ? unpackedCandidate : asarCandidate;
    const mimeTypes = {
      '.json': 'application/json; charset=utf-8',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.dat': 'application/octet-stream',
    };
    unityAssetServer = http.createServer((req, res) => {
      try {
        const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
        const safeRel = path.normalize(cleanUrl).replace(/^(\.\.[\/\\])+/, '').replace(/^[\/\\]+/, '');
        const fullPath = path.join(rootDir, safeRel);
        if (!fullPath.startsWith(rootDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
          res.end('Not found');
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': mimeTypes[ext] || 'application/octet-stream',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=3600',
        });
        fs.createReadStream(fullPath).pipe(res);
      } catch {
        res.writeHead(500, { 'Access-Control-Allow-Origin': '*' });
        res.end('Error');
      }
    });
    unityAssetServer.listen(0, '127.0.0.1', () => {
      const addr = unityAssetServer.address();
      if (addr && typeof addr === 'object') {
        unityAssetsBaseUrl = `http://127.0.0.1:${addr.port}/`;
      }
      resolve(unityAssetsBaseUrl);
    });
  });
}

let mainWindow = null;
let hudWindow = null;
let tray = null;
let isQuitting = false;
let minimizeToTray = false;
const discordRpc = createDiscordRpc();
let hudApplyingPreset = false;
// Épingle de la grande fenêtre (réglage de l'utilisateur). Le HUD, lui, reste toujours au premier plan.
let mainPinned = true;
let lastHudPos = null;
let isClickThrough = false;
let currentMode = 'expanded';
let currentHudPreset = 'compact';
let isSwitchingMode = false;
const HUD_SIZE_PRESETS = {
  micro: { width: 264, height: 228 },
  compact: { width: 300, height: 440 },
  comfort: { width: 376, height: 575 },
};
let savedBounds = {
  expanded: { width: 1180, height: 780 },
  hud: { width: 300, height: 440 },
};
// Taille choisie par l'utilisateur pour chaque mode (XS / S / M), gardée d'un lancement à l'autre.
const hudBoundsFile = () => path.join(app.getPath('userData'), 'hud-bounds.json');
let hudModeSizes = {};
try { hudModeSizes = JSON.parse(fs.readFileSync(hudBoundsFile(), 'utf8')) || {}; } catch { hudModeSizes = {}; }
let hudSizeTimer = null;
function rememberHudSize(preset, width, height) {
  hudModeSizes[preset] = { width, height };
  clearTimeout(hudSizeTimer);
  hudSizeTimer = setTimeout(() => {
    try { fs.writeFileSync(hudBoundsFile(), JSON.stringify(hudModeSizes)); } catch { /* disque plein ou lecture seule */ }
  }, 600);
}
function hudSizeFor(preset) {
  const base = HUD_SIZE_PRESETS[preset] || HUD_SIZE_PRESETS.compact;
  const mine = hudModeSizes[preset];
  if (!mine) return base;
  return { width: Math.max(244, Math.min(560, mine.width || base.width)), height: Math.max(150, mine.height || base.height) };
}

// Persistent pre-compiled Win32 PowerShell helper (zero compilation delay per click!)
let helperProc = null;
let localAi = null;
let helperReady = false;
let helperQueue = [];
let activeRequest = null;

const HELPER_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class UnityInputBridge {
  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public InputUnion U;
  }

  [StructLayout(LayoutKind.Explicit)]
  public struct InputUnion {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  private const uint INPUT_KEYBOARD = 1;
  private const uint KEYEVENTF_KEYUP = 0x0002;

  [DllImport("user32.dll", SetLastError = true)]
  private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [DllImport("user32.dll")]
  private static extern uint MapVirtualKey(uint uCode, uint uMapType);

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("kernel32.dll")]
  public static extern uint GetCurrentThreadId();

  [DllImport("user32.dll")]
  public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

  public static bool ForceFocus(IntPtr targetHwnd) {
    if (IsIconic(targetHwnd)) {
      ShowWindowAsync(targetHwnd, 9);
      Thread.Sleep(90);
    }

    IntPtr fgHwnd = GetForegroundWindow();
    uint dummy;
    uint fgThread = fgHwnd != IntPtr.Zero ? GetWindowThreadProcessId(fgHwnd, out dummy) : 0;
    uint targetThread = GetWindowThreadProcessId(targetHwnd, out dummy);
    uint curThread = GetCurrentThreadId();

    bool attachedFg = false;
    bool attachedTarget = false;
    try {
      if (fgThread != 0 && fgThread != curThread) attachedFg = AttachThreadInput(curThread, fgThread, true);
      if (targetThread != 0 && targetThread != curThread) attachedTarget = AttachThreadInput(curThread, targetThread, true);

      SendKeyRaw(0x12, false);
      Thread.Sleep(10);
      SendKeyRaw(0x12, true);

      BringWindowToTop(targetHwnd);
      SetForegroundWindow(targetHwnd);
      Thread.Sleep(55);
    } finally {
      if (attachedTarget) AttachThreadInput(curThread, targetThread, false);
      if (attachedFg) AttachThreadInput(curThread, fgThread, false);
    }

    return GetForegroundWindow() == targetHwnd;
  }

  public static void SendKeyRaw(ushort vk, bool keyUp) {
    ushort scan = (ushort)MapVirtualKey(vk, 0);
    INPUT[] inp = new INPUT[1];
    inp[0].type = INPUT_KEYBOARD;
    inp[0].U.ki.wVk = vk;
    inp[0].U.ki.wScan = scan;
    inp[0].U.ki.dwFlags = keyUp ? KEYEVENTF_KEYUP : 0;
    inp[0].U.ki.time = 0;
    inp[0].U.ki.dwExtraInfo = IntPtr.Zero;
    SendInput(1, inp, Marshal.SizeOf(typeof(INPUT)));
  }

  public static void TapKey(ushort vk, int holdMs, int afterMs) {
    SendKeyRaw(vk, false);
    Thread.Sleep(holdMs);
    SendKeyRaw(vk, true);
    Thread.Sleep(afterMs);
  }

  public static void SendCtrlCombo(ushort vk, int holdMs, int afterMs) {
    SendKeyRaw(0x11, false);
    Thread.Sleep(20);
    SendKeyRaw(vk, false);
    Thread.Sleep(holdMs);
    SendKeyRaw(vk, true);
    Thread.Sleep(18);
    SendKeyRaw(0x11, true);
    Thread.Sleep(afterMs);
  }
}
"@

[Console]::Out.WriteLine("READY")
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if ($line -eq "QUIT") { break }

  try {
    $req = $line | ConvertFrom-Json
    if ($req.cmd -eq "LIST") {
      $procs = @(Get-Process | Where-Object {
        $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -and ($_.ProcessName -match '^Dofus')
      } | Select-Object Id, ProcessName, MainWindowTitle)
      $out = @{ id = $req.id; ok = $true; windows = $procs } | ConvertTo-Json -Compress -Depth 4
      [Console]::Out.WriteLine($out)
      [Console]::Out.Flush()
    }
    elseif ($req.cmd -eq "TRAVEL") {
      $preferred = [string]$req.preferredTitle
      $candidates = @(Get-Process | Where-Object {
        $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -and ($_.ProcessName -match '^Dofus')
      })

      $target = $null
      if ($preferred -ne '') {
        $target = $candidates | Where-Object { $_.MainWindowTitle -like "*$preferred*" } | Select-Object -First 1
      }
      if (-not $target) {
        $target = $candidates | Select-Object -First 1
      }

      if (-not $target) {
        $out = @{ id = $req.id; status = "dofus_not_found"; targetWindow = $null } | ConvertTo-Json -Compress
        [Console]::Out.WriteLine($out)
        [Console]::Out.Flush()
        continue
      }

      $hwnd = $target.MainWindowHandle
      $focused = [UnityInputBridge]::ForceFocus($hwnd)
      if (-not $focused) {
        Start-Sleep -Milliseconds 40
        $focused = [UnityInputBridge]::ForceFocus($hwnd)
      }

      if (-not $focused) {
        $out = @{ id = $req.id; status = "focus_failed"; targetWindow = $target.MainWindowTitle } | ConvertTo-Json -Compress
        [Console]::Out.WriteLine($out)
        [Console]::Out.Flush()
        continue
      }

      $chatVk = if ($req.chatKey -eq "Enter") { [uint16]0x0D } else { [uint16]0x20 }
      Start-Sleep -Milliseconds 45

      # Instant Unity-safe hardware key sequence (~260ms total!)
      [UnityInputBridge]::TapKey($chatVk, 28, 55)
      [UnityInputBridge]::SendCtrlCombo(0x41, 24, 25)
      [UnityInputBridge]::SendCtrlCombo(0x56, 28, 45)
      [UnityInputBridge]::TapKey(0x0D, 28, 60)

      if ($req.autoConfirm) {
        Start-Sleep -Milliseconds 150
        [UnityInputBridge]::TapKey(0x0D, 28, 20)
      }

      $out = @{ id = $req.id; status = "sent"; targetWindow = $target.MainWindowTitle } | ConvertTo-Json -Compress
      [Console]::Out.WriteLine($out)
      [Console]::Out.Flush()
    }
  } catch {
    $out = @{ id = 0; status = "error"; error = $_.Exception.Message } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($out)
    [Console]::Out.Flush()
  }
}
`;

function startInputHelper() {
  if (helperProc) return;
  helperReady = false;

  const encoded = Buffer.from(HELPER_SCRIPT, 'utf16le').toString('base64');
  helperProc = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
  );

  const rl = readline.createInterface({ input: helperProc.stdout });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (trimmed === 'READY') {
      helperReady = true;
      pumpHelperQueue();
      return;
    }
    if (activeRequest) {
      const req = activeRequest;
      activeRequest = null;
      clearTimeout(req.timer);
      try {
        req.resolve(JSON.parse(trimmed));
      } catch {
        req.resolve({ status: 'error', error: 'Réponse helper invalide' });
      }
      pumpHelperQueue();
    }
  });

  helperProc.on('exit', () => {
    helperProc = null;
    helperReady = false;
    if (activeRequest) {
      clearTimeout(activeRequest.timer);
      activeRequest.resolve({ status: 'error', error: 'Helper redémarré' });
      activeRequest = null;
    }
  });
}

let reqSeq = 1;
function sendToHelper(payload, timeoutMs = 4500) {
  if (!helperProc) startInputHelper();
  return new Promise((resolve) => {
    const id = reqSeq++;
    helperQueue.push({ id, payload: { ...payload, id }, resolve, timeoutMs });
    pumpHelperQueue();
  });
}

function pumpHelperQueue() {
  if (!helperReady || !helperProc || activeRequest || helperQueue.length === 0) return;
  const next = helperQueue.shift();
  const timer = setTimeout(() => {
    if (activeRequest === next) {
      activeRequest = null;
      next.resolve({ status: 'error', error: 'Délai dépassé' });
      pumpHelperQueue();
    }
  }, next.timeoutMs);
  next.timer = timer;
  activeRequest = next;
  helperProc.stdin.write(JSON.stringify(next.payload) + '\n');
}

async function listDofusWindows() {
  const res = await sendToHelper({ cmd: 'LIST' }, 4000);
  if (res && Array.isArray(res.windows)) return res.windows;
  return [];
}

async function sendTravelToDofus({ x, y, preferredTitle, autoConfirm = true, chatKey = ' ' }) {
  const command = `/travel ${x} ${y}`;
  clipboard.writeText(command);

  for (const w of [mainWindow, hudWindow]) {
    if (w && !w.isDestroyed()) w.blur();
  }

  const res = await sendToHelper(
    {
      cmd: 'TRAVEL',
      preferredTitle: preferredTitle || '',
      autoConfirm: Boolean(autoConfirm),
      chatKey: chatKey || ' ',
    },
    5000
  );

  if (res?.status === 'sent') {
    return { status: 'sent', command, targetWindow: res.targetWindow || 'Dofus' };
  }
  if (res?.status === 'dofus_not_found') {
    return { status: 'dofus_not_found', command, targetWindow: null };
  }
  if (res?.status === 'focus_failed') {
    return {
      status: 'clipboard_only',
      command,
      targetWindow: res.targetWindow || null,
      error: 'Impossible de focus la fenêtre Dofus — /travel copié !',
    };
  }
  return {
    status: 'clipboard_only',
    command,
    targetWindow: null,
    error: res?.error || 'Fallback presse-papier',
  };
}

// Windows coupe parfois les « effets d'animation » : Chromium annonce alors prefers-reduced-motion
// et l'app devient figée. On force « no-preference » par défaut ; l'option permet de respecter Windows.
let respectReducedMotion = false;
function applyMotionPreference(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const dbg = win.webContents.debugger;
    if (!dbg.isAttached()) dbg.attach('1.3');
    dbg.sendCommand('Emulation.setEmulatedMedia', {
      features: respectReducedMotion ? [] : [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
    }).catch(() => {});
  } catch {
    // Débogueur indisponible : on garde le comportement du système.
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'DODEX',
    icon: path.join(__dirname, '..', 'assets', 'dodex-icon.png'),
    width: savedBounds.expanded.width,
    height: savedBounds.expanded.height,
    minWidth: 244,
    minHeight: 150,
    frame: false,
    transparent: false,
    roundedCorners: true,
    alwaysOnTop: true,
    hasShadow: true,
    resizable: true,
    skipTaskbar: false,
    backgroundColor: '#050507',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const hotIndex = getActiveHotUpdateIndex();
    mainWindow.loadFile(hotIndex || path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('resize', () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMaximized() || isSwitchingMode) return;
    const [w, h] = mainWindow.getSize();
    if (w >= 720 && h >= 500) {
      savedBounds.expanded = { width: w, height: h };
    }
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximize-changed', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximize-changed', false);
    }
  });

  mainWindow.webContents.on('did-finish-load', () => applyMotionPreference(mainWindow));

  mainWindow.on('close', (e) => {
    // Sans icône près de l'horloge, une fenêtre cachée serait impossible à rouvrir.
    if (!isQuitting && minimizeToTray && tray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (hudWindow && !hudWindow.isDestroyed()) hudWindow.close();
  });
}

function setupTray() {
  if (tray) return;
  try {
    const iconPath = path.join(__dirname, '..', 'assets', 'dodex-icon.png');
    const rawIcon = nativeImage.createFromPath(iconPath);
    const trayIcon = rawIcon.isEmpty() ? rawIcon : rawIcon.resize({ width: 16, height: 16 });
    tray = new Tray(trayIcon);
    tray.setToolTip('DODEX — Compagnon Dofus 3 Unity');
    const showMain = () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
        return;
      }
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    };
    const menu = Menu.buildFromTemplate([
      { label: 'Afficher DODEX', click: showMain },
      { label: 'Ouvrir / Fermer le HUD', click: () => toggleHudWindow() },
      { type: 'separator' },
      {
        label: 'Quitter DODEX',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        mainWindow.hide();
      } else {
        showMain();
      }
    });
  } catch {
    tray = null;
  }
}

// Le HUD est une vraie deuxième fenêtre : la grande fenêtre DODEX reste ouverte à côté.
function createHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) {
    if (!hudWindow.isVisible()) hudWindow.show();
    hudWindow.focus();
    return hudWindow;
  }
  const preset = hudSizeFor(currentHudPreset);
  const ref = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : null;
  const wa = (ref ? screen.getDisplayMatching(ref) : screen.getPrimaryDisplay()).workArea;
  const w = Math.max(244, Math.min(520, savedBounds.hud.width || preset.width));
  const h = Math.max(150, Math.min(wa.height - 24, savedBounds.hud.height || preset.height));
  const x = lastHudPos ? lastHudPos.x : wa.x + wa.width - w - 12;
  const y = lastHudPos ? lastHudPos.y : wa.y + 12;

  hudWindow = new BrowserWindow({
    title: 'DODEX HUD',
    icon: path.join(__dirname, '..', 'assets', 'dodex-icon.png'),
    x,
    y,
    width: w,
    height: h,
    minWidth: 244,
    minHeight: 150,
    frame: false,
    transparent: false,
    roundedCorners: true,
    alwaysOnTop: true,
    hasShadow: true,
    resizable: true,
    skipTaskbar: true,
    backgroundColor: '#050507',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  hudWindow.setAlwaysOnTop(true, 'screen-saver');
  hudWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    hudWindow.loadURL(`${devUrl.replace(/\/$/, '')}/?hud=1`);
  } else {
    const hotIndex = getActiveHotUpdateIndex();
    hudWindow.loadFile(hotIndex || path.join(__dirname, '..', 'dist', 'index.html'), { query: { hud: '1' } });
  }

  const win = hudWindow;
  win.on('resize', () => {
    if (win.isDestroyed()) return;
    const [rw, rh] = win.getSize();
    if (rw >= 244 && rw <= 560 && rh >= 150) {
      savedBounds.hud = { width: rw, height: rh };
      if (!hudApplyingPreset) rememberHudSize(currentHudPreset, rw, rh);
    }
  });
  win.on('move', () => {
    if (win.isDestroyed()) return;
    const b = win.getBounds();
    lastHudPos = { x: b.x, y: b.y };
  });
  win.webContents.on('did-finish-load', () => applyMotionPreference(win));
  win.on('closed', () => {
    if (hudWindow === win) hudWindow = null;
    currentMode = 'expanded';
    isClickThrough = false;
    setHudShortcuts(false);
  });

  currentMode = 'hud';
  setHudShortcuts(true);
  return win;
}

// Raccourcis modifiables (voir window:set-keybinds). Les touches du HUD ne sont actives que si le HUD est ouvert,
// pour ne pas prendre ces touches aux autres logiciels le reste du temps.
const DEFAULT_KEYBINDS = {
  toggleAll: 'Alt+G', toggleHud: 'Alt+H', clickThrough: 'Alt+L',
  prev: 'Alt+Left', next: 'Alt+Right', validate: 'Alt+V', copy: 'Alt+T', hint: 'Alt+I',
};
const HUD_ACTIONS = ['prev', 'next', 'validate', 'copy', 'hint'];
let keybinds = { ...DEFAULT_KEYBINDS };
const registeredKeys = new Set();
let hudShortcutsOn = false;

function tryRegister(keys, handler) {
  try {
    if (globalShortcut.register(keys, handler)) {
      registeredKeys.add(keys);
      return true;
    }
  } catch { /* accélérateur invalide */ }
  return false;
}

function setHudShortcuts(active) {
  hudShortcutsOn = active;
  for (const action of HUD_ACTIONS) {
    const keys = keybinds[action];
    if (!keys) continue;
    globalShortcut.unregister(keys);
    registeredKeys.delete(keys);
    if (!active) continue;
    tryRegister(keys, () => {
      if (!hudWindow || hudWindow.isDestroyed() || !hudWindow.isVisible()) return;
      if (action === 'hint' && hintBubbleWindow && !hintBubbleWindow.isDestroyed()) {
        hintBubbleWindow.close();
        return;
      }
      hudWindow.webContents.send('hud:shortcut', action);
    });
  }
}

function toggleAllWindows() {
  const wins = [mainWindow, hudWindow].filter((w) => w && !w.isDestroyed());
  if (!wins.length) return;
  const anyVisible = wins.some((w) => w.isVisible());
  for (const w of wins) {
    if (anyVisible) {
      w.hide();
    } else {
      w.show();
      if (w === hudWindow || mainPinned) w.setAlwaysOnTop(true, 'screen-saver');
    }
  }
}

// Clic traversant sur le HUD (ou sur la grande fenêtre si le HUD est fermé).
function toggleClickThrough() {
  const target = [hudWindow, mainWindow].find((w) => w && !w.isDestroyed());
  if (!target) return;
  isClickThrough = !isClickThrough;
  target.setIgnoreMouseEvents(isClickThrough, { forward: true });
  target.webContents.send('overlay:lock-changed', isClickThrough);
}

/** Enregistre les raccourcis globaux. Renvoie la liste des actions dont la touche est refusée (invalide, en double ou prise). */
function applyKeybinds(requested) {
  for (const keys of registeredKeys) globalShortcut.unregister(keys);
  registeredKeys.clear();
  const next = { ...DEFAULT_KEYBINDS };
  for (const id of Object.keys(DEFAULT_KEYBINDS)) {
    const value = requested && typeof requested[id] === 'string' ? requested[id].trim() : '';
    if (value) next[id] = value;
  }
  keybinds = next;
  const failed = [];
  const seen = new Set();
  const handlers = { toggleAll: toggleAllWindows, toggleHud: toggleHudWindow, clickThrough: toggleClickThrough };
  for (const [id, handler] of Object.entries(handlers)) {
    const keys = keybinds[id];
    if (seen.has(keys.toLowerCase()) || !tryRegister(keys, handler)) failed.push(id);
    seen.add(keys.toLowerCase());
  }
  for (const id of HUD_ACTIONS) {
    const keys = keybinds[id];
    if (seen.has(keys.toLowerCase())) failed.push(id);
    seen.add(keys.toLowerCase());
  }
  if (hudShortcutsOn) setHudShortcuts(true);
  return failed;
}

function registerShortcuts() {
  applyKeybinds(keybinds);
}

function toggleHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.close();
  } else {
    createHudWindow();
  }
}

// 'hud' ouvre la fenêtre HUD ; 'expanded' ramène la grande fenêtre devant (le HUD reste ouvert).
function applyWindowMode(mode) {
  if (mode === 'hud') {
    createHudWindow();
    return;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainPinned) mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.focus();
}

app.whenReady().then(async () => {
  await startUnityAssetServer();
  startInputHelper();

  ipcMain.on('unity:get-assets-url', (event) => {
    event.returnValue = unityAssetsBaseUrl;
  });

  createWindow();
  setupTray();
  registerShortcuts();

  const winOf = (e) => BrowserWindow.fromWebContents(e.sender) || mainWindow;

  ipcMain.handle('window:minimize', (e) => winOf(e)?.minimize());
  ipcMain.handle('window:toggle-maximize', (e) => {
    const win = winOf(e);
    if (!win || win.isDestroyed()) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    } else {
      win.maximize();
      return true;
    }
  });
  ipcMain.handle('window:is-maximized', (e) => {
    const win = winOf(e);
    return Boolean(win && !win.isDestroyed() && win.isMaximized());
  });
  ipcMain.handle('window:close', (e) => winOf(e)?.close());
  ipcMain.handle('window:hide', (e) => winOf(e)?.hide());

  ipcMain.handle('window:set-keybinds', (_e, map) => ({ failed: applyKeybinds(map), defaults: DEFAULT_KEYBINDS }));

  ipcMain.handle('window:set-always-on-top', (e, flag) => {
    const win = winOf(e);
    if (!win) return false;
    // Le HUD n'est jamais épinglable : il reste au premier plan quoi qu'on fasse dans la grande fenêtre.
    if (win === hudWindow) {
      win.setAlwaysOnTop(true, 'screen-saver');
      return true;
    }
    mainPinned = Boolean(flag);
    if (mainPinned) win.setAlwaysOnTop(true, 'screen-saver');
    else win.setAlwaysOnTop(false);
    return mainPinned;
  });

  ipcMain.handle('window:set-opacity', (e, value) => {
    const win = winOf(e);
    if (!win) return 1;
    const clamped = Math.max(0.25, Math.min(1, Number(value) || 1));
    win.setOpacity(clamped);
    return clamped;
  });

  ipcMain.handle('window:set-zoom', (e, value) => {
    const win = winOf(e);
    if (!win) return 1;
    const clamped = Math.max(0.75, Math.min(1.35, Number(value) || 1));
    win.webContents.setZoomFactor(clamped);
    return clamped;
  });

  ipcMain.handle('window:set-respect-motion', (_e, flag) => {
    respectReducedMotion = Boolean(flag);
    applyMotionPreference(mainWindow);
    applyMotionPreference(hudWindow);
    return respectReducedMotion;
  });

  ipcMain.handle('window:set-minimize-to-tray', (_e, flag) => {
    minimizeToTray = Boolean(flag);
    return minimizeToTray;
  });

  ipcMain.handle('discord:set-enabled', (_e, flag) => {
    return discordRpc.setEnabled(Boolean(flag));
  });

  ipcMain.handle('discord:set-activity', (_e, payload) => {
    return discordRpc.setActivity(payload);
  });

  ipcMain.handle('discord:get-status', () => {
    return discordRpc.getStatus();
  });

  ipcMain.handle('window:set-mode', (_e, mode) => {
    if (['expanded', 'hud'].includes(mode)) {
      applyWindowMode(mode);
    }
    return currentMode;
  });

  ipcMain.handle('window:set-hud-preset', (_e, preset) => {
    const safe = ['micro', 'compact', 'comfort'].includes(preset) ? preset : 'compact';
    currentHudPreset = safe;
    const size = hudSizeFor(safe);
    savedBounds.hud = { width: size.width, height: size.height };
    if (hudWindow && !hudWindow.isDestroyed()) {
      const currBounds = hudWindow.getBounds();
      const wa = (screen.getDisplayMatching(currBounds) || screen.getPrimaryDisplay()).workArea;
      const targetW = Math.min(size.width, wa.width - 16);
      const targetH = Math.min(size.height, wa.height - 24);
      const onRightHalf = currBounds.x + currBounds.width / 2 > wa.x + wa.width / 2;
      const desiredX = onRightHalf ? currBounds.x + currBounds.width - targetW : currBounds.x;
      const nextX = Math.max(wa.x + 8, Math.min(desiredX, wa.x + wa.width - targetW - 8));
      const nextY = Math.max(wa.y + 8, Math.min(currBounds.y, wa.y + wa.height - targetH - 8));
      hudWindow.setMinimumSize(244, 150);
      hudApplyingPreset = true;
      hudWindow.setBounds({ x: Math.round(nextX), y: Math.round(nextY), width: Math.round(targetW), height: Math.round(targetH) }, false);
      setTimeout(() => { hudApplyingPreset = false; }, 250);
    }
    return currentHudPreset;
  });

  ipcMain.handle('window:snap-hud-edge', (e, edge) => {
    const win = [hudWindow, winOf(e)].find((w) => w && !w.isDestroyed());
    if (!win) return;
    const currBounds = win.getBounds();
    const wa = (screen.getDisplayMatching(currBounds) || screen.getPrimaryDisplay()).workArea;
    const nextX = edge === 'left' ? wa.x + 8 : wa.x + wa.width - currBounds.width - 8;
    const nextY = Math.max(wa.y + 8, Math.min(currBounds.y, wa.y + wa.height - currBounds.height - 8));
    win.setBounds({ x: Math.round(nextX), y: Math.round(nextY), width: currBounds.width, height: currBounds.height }, false);
  });

  ipcMain.handle('window:set-click-through', (e, flag) => {
    isClickThrough = Boolean(flag);
    winOf(e)?.setIgnoreMouseEvents(isClickThrough, { forward: true });
    return isClickThrough;
  });

  ipcMain.handle('window:list-dofus', async () => {
    return await listDofusWindows();
  });

  ipcMain.handle('travel:execute', async (_e, payload) => {
    const { x, y, autoSend = true, preferredTitle = '', autoConfirm = true, chatKey = ' ' } = payload || {};
    const command = `/travel ${x} ${y}`;
    if (!autoSend) {
      clipboard.writeText(command);
      return { status: 'clipboard_only', command, targetWindow: null };
    }
    return await sendTravelToDofus({ x, y, preferredTitle, autoConfirm, chatKey });
  });

  ipcMain.handle('clipboard:copy', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('clipboard:read', () => {
    try {
      return clipboard.readText() || '';
    } catch {
      return '';
    }
  });

  ipcMain.on('app:get-version', (event) => {
    event.returnValue = getEffectiveVersion();
  });

  ipcMain.handle('update:check', async () => {
    try {
      const info = await checkForGitHubUpdate();
      return { ok: true, info };
    } catch (err) {
      return { ok: false, error: err?.message || 'Impossible de contacter GitHub' };
    }
  });

  ipcMain.handle('update:download', async (_e, payload) => {
    try {
      const { downloadUrl, assetName } = payload || {};
      if (!offeredUpdate || downloadUrl !== offeredUpdate.browser_download_url || assetName !== offeredUpdate.name || !downloadUrl.startsWith('https://github.com/')) {
        return { ok: false, error: 'Lien de téléchargement invalide' };
      }
      return await downloadUpdateFile(downloadUrl, assetName);
    } catch (err) {
      return { ok: false, error: err?.message || 'Erreur lors du téléchargement' };
    }
  });

  ipcMain.handle('update:cancel', () => {
    cancelActiveUpdateDownload();
    sendUpdateProgress({ status: 'cancelled', percent: 0, transferredBytes: 0, totalBytes: 0, speedBps: 0 });
    return true;
  });

  ipcMain.handle('update:install', async (_e, filePath) => {
    const updateDir = path.join(os.tmpdir(), 'DODEX-Update');
    const resolved = path.resolve(String(filePath || ''));
    if (!offeredUpdate || resolved !== path.join(updateDir, offeredUpdate.name) || !fs.existsSync(resolved) || fs.statSync(resolved).size !== offeredUpdate.size) {
      return { ok: false, error: 'Fichier de mise à jour introuvable' };
    }

    if (offeredUpdate.digest) {
      const hash = require('node:crypto').createHash('sha256');
      for await (const chunk of fs.createReadStream(resolved)) hash.update(chunk);
      if ('sha256:' + hash.digest('hex') !== offeredUpdate.digest) {
        return { ok: false, error: 'Téléchargement corrompu. Relance le téléchargement.' };
      }
    }

    if (resolved.toLowerCase().endsWith('.zip')) {
      try {
        const hotBase = path.join(app.getPath('userData'), 'hot-updates');
        const stageDir = path.join(hotBase, 'staging');
        const activeDir = path.join(hotBase, 'active');
        fs.rmSync(stageDir, { recursive: true, force: true });
        fs.mkdirSync(stageDir, { recursive: true });

        await new Promise((res, rej) => {
          const ps = spawn(
            'powershell.exe',
            [
              '-NoProfile',
              '-ExecutionPolicy',
              'Bypass',
              '-Command',
              'Expand-Archive -LiteralPath $env:DODEX_ZIP -DestinationPath $env:DODEX_STAGE -Force -ErrorAction Stop',
            ],
            { windowsHide: true, env: { ...process.env, DODEX_ZIP: resolved, DODEX_STAGE: stageDir,
              PSModulePath: path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules') } }
          );
          ps.on('exit', (code) => (code === 0 ? res() : rej(new Error(`Extraction zip échouée (${code})`))));
          ps.on('error', rej);
        });

        if (readPatch(stageDir, runtime) !== offeredUpdate.version) {
          return { ok: false, error: 'Patch incomplet ou incompatible avec cette installation.' };
        }
        const backup = path.join(hotBase, 'previous');
        fs.rmSync(backup, { recursive: true, force: true });
        if (fs.existsSync(activeDir)) fs.renameSync(activeDir, backup);
        try {
          fs.renameSync(stageDir, activeDir);
        } catch (err) {
          if (fs.existsSync(backup)) fs.renameSync(backup, activeDir);
          throw err;
        }
        try {
          fs.unlinkSync(resolved);
        } catch {}

        setTimeout(() => {
          app.relaunch();
          app.exit(0);
        }, 350);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || 'Erreur application MAJ rapide' };
      }
    }

    // Full Windows NSIS installer fallback (.exe)
    if (!resolved.toLowerCase().endsWith('.exe')) {
      return { ok: false, error: 'Format de mise à jour non supporté' };
    }
    try {
      const child = spawn(resolved, [], { detached: true, stdio: 'ignore' });
      await require('node:events').once(child, 'spawn');
      child.unref();
      setTimeout(() => {
        app.quit();
      }, 450);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || "Impossible de lancer l'installeur" };
    }
  });

  ipcMain.handle('dpln:fetch-quest', async (_e, payload) => {
    try {
      const questName = String(payload?.questName || '').trim();
      const dplnSlug = String(payload?.dplnSlug || '').trim();
      if (!questName && !dplnSlug) return null;
      const cacheDir = path.join(app.getPath('userData'), 'dpln-cache');
      return await fetchDplnQuestGuide(questName, dplnSlug, cacheDir);
    } catch {
      return null;
    }
  });

  ipcMain.handle('dpln:fetch-dungeon', (_e, page) =>
    fetchDplnDungeonGuide(page, path.join(app.getPath('userData'), 'dpln-cache')));

  ipcMain.handle('tougli:list-guides', async () => {
    try {
      return await fetchJsonHttps('https://api.tougli.barbofus.com/api/guide/list');
    } catch {
      return null;
    }
  });

  ipcMain.handle('tougli:get-guide', async (_e, slug) => {
    try {
      const safeSlug = encodeURIComponent(String(slug || '').trim());
      if (!safeSlug) return null;
      return await fetchJsonHttps(`https://api.tougli.barbofus.com/api/guide/details/${safeSlug}`);
    } catch {
      return null;
    }
  });

  ipcMain.handle('hint:open-bubble', (_e, payload) => {
    return openOrUpdateHintBubble(payload);
  });

  ipcMain.handle('hint:close-bubble', () => {
    if (hintBubbleWindow && !hintBubbleWindow.isDestroyed()) {
      hintBubbleWindow.close();
      hintBubbleWindow = null;
    }
    return true;
  });

  localAi = createLocalAi({
    dir: path.join(app.getPath('userData'), 'ia-locale'),
    catalog: localAiCatalog,
    fetch: (url, init) => net.fetch(url, init),
    onChange: (status) => BrowserWindow.getAllWindows().forEach((w) => !w.isDestroyed() && w.webContents.send('ai:local', status)),
  });
  const secure = {
    dir: app.getPath('userData'),
    encrypt: (text) => {
      if (!safeStorage.isEncryptionAvailable()) throw new Error('Chiffrement Windows indisponible');
      return safeStorage.encryptString(text);
    },
    decrypt: (buffer) => safeStorage.decryptString(buffer),
    fetch: (url, init) => net.fetch(url, init),
    openBrowser: (url) => shell.openExternal(url),
  };
  const guard = {
    isTrusted: (event) => {
      const url = event.senderFrame?.url || '';
      const devUrl = process.env.VITE_DEV_SERVER_URL;
      return url.startsWith('file:') || Boolean(devUrl && url.startsWith(devUrl));
    },
    // La fenêtre « toujours devant » cacherait la page de connexion du navigateur.
    around: async (run) => {
      const onTop = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop());
      if (onTop) mainWindow.setAlwaysOnTop(false);
      try {
        return await run();
      } finally {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (onTop && mainPinned) mainWindow.setAlwaysOnTop(true, 'screen-saver');
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
  };
  registerAiIpc({ ipcMain, localAi, bridge: createAiBridge({ localAi, ...secure }), ...guard });
  registerAccountIpc({ ipcMain, bridge: createAccountBridge({ config: require('./account-config.json'), ...secure }), ...guard });

  ipcMain.handle('shell:open-external', (_e, url) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  discordRpc.destroy();
  if (tray) {
    try {
      tray.destroy();
    } catch {}
    tray = null;
  }
  localAi?.kill();
  globalShortcut.unregisterAll();
  if (helperProc) {
    try {
      helperProc.stdin.write('QUIT\n');
      helperProc.kill();
    } catch {}
    helperProc = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
