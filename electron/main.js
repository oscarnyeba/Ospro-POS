const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const isDev = !app.isPackaged;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

let serverProcess = null;
let mainWindow = null;
let splashWindow = null;

function getBundlePath() {
  if (isDev) return path.join(__dirname, '..', 'desktop-bundle');
  return path.join(process.resourcesPath, 'app');
}

function getServerPath() {
  return path.join(getBundlePath(), 'server');
}

function getUserEnvPath() {
  return path.join(app.getPath('userData'), '.env');
}

function getPortFromEnv() {
  try {
    const content = fs.readFileSync(getUserEnvPath(), 'utf8');
    const match = content.match(/^PORT=(\d+)/m);
    if (match) return Number(match[1]);
  } catch {
    // use default
  }
  return 4000;
}

function ensureUserEnv() {
  const envPath = getUserEnvPath();
  if (fs.existsSync(envPath)) return envPath;

  const templatePath = isDev
    ? path.join(__dirname, 'default.env.template')
    : path.join(getBundlePath(), 'default.env.template');

  let content = fs.readFileSync(templatePath, 'utf8');
  content = content.replace(
    'JWT_SECRET=CHANGE_ME_ON_FIRST_RUN',
    `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`
  );

  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, content);
  return envPath;
}

function getServerEnv() {
  const userData = app.getPath('userData');
  const serverPath = getServerPath();
  const clientDist = path.join(getBundlePath(), 'client', 'dist');

  return {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    USER_ENV_PATH: getUserEnvPath(),
    APP_DATA_PATH: userData,
    BACKUP_DIR: path.join(userData, 'backups'),
    CLIENT_DIST_PATH: clientDist,
    SERVE_CLIENT: 'true',
    NODE_ENV: 'production',
    ENABLE_AUTO_BACKUP: 'true',
  };
}

function runNodeScript(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      env: getServerEnv(),
      cwd: options.cwd,
      windowsHide: true,
      stdio: options.stdio ?? 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command failed (exit ${code}): ${args.join(' ')}`));
    });
    return child;
  });
}

async function runMigrations() {
  const serverPath = getServerPath();
  const prismaCli = path.join(serverPath, 'node_modules', 'prisma', 'build', 'index.js');
  if (!fs.existsSync(prismaCli)) {
    console.warn('Prisma CLI not found, skipping migrations');
    return;
  }
  await runNodeScript([prismaCli, 'migrate', 'deploy'], { cwd: serverPath });
}

async function seedIfNeeded() {
  const flagFile = path.join(app.getPath('userData'), '.db-seeded');
  if (fs.existsSync(flagFile)) return;

  const serverPath = getServerPath();
  const prismaCli = path.join(serverPath, 'node_modules', 'prisma', 'build', 'index.js');
  if (!fs.existsSync(prismaCli)) return;

  try {
    await runNodeScript([prismaCli, 'db', 'seed'], { cwd: serverPath, stdio: 'pipe' });
    fs.writeFileSync(flagFile, new Date().toISOString());
  } catch (err) {
    console.warn('[seed]', err.message);
  }
}

function startServer() {
  const serverPath = getServerPath();
  const entry = path.join(serverPath, 'dist', 'index.js');

  serverProcess = spawn(process.execPath, [entry], {
    env: getServerEnv(),
    cwd: serverPath,
    windowsHide: true,
    stdio: 'pipe',
  });

  serverProcess.stdout?.on('data', (d) => console.log('[server]', d.toString().trim()));
  serverProcess.stderr?.on('data', (d) => console.error('[server]', d.toString().trim()));
  serverProcess.on('close', (code) => {
    console.log('[server] exited', code);
    serverProcess = null;
  });
}

function stopServer() {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
}

function waitForServer(port, attempts = 60) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry();
      });
      req.on('error', retry);
      req.setTimeout(1000, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      tries += 1;
      if (tries >= attempts) {
        reject(new Error('Server failed to start'));
        return;
      }
      setTimeout(check, 500);
    };
    check();
  });
}

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 380,
    frame: false,
    transparent: false,
    resizable: false,
    center: true,
    alwaysOnTop: true,
    icon: path.join(__dirname, 'logo.png'),
    webPreferences: { nodeIntegration: false },
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
}

function setSplashStatus(text) {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.webContents.executeJavaScript(
      `document.getElementById('status').textContent = ${JSON.stringify(text)}`
    );
  }
}

function createMainWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'OSPRO SOLUTIONS',
    icon: path.join(__dirname, 'logo.png'),
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    autoHideMenuBar: true,
  });

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadURL(url);
}

async function startProduction() {
  createSplash();
  setSplashStatus('Preparing configuration…');
  ensureUserEnv();

  setSplashStatus('Applying database migrations…');
  try {
    await runMigrations();
  } catch (err) {
    console.error(err);
    setSplashStatus('Migration failed — check PostgreSQL');
    const { response } = await dialog.showMessageBox({
      type: 'error',
      title: 'Database Error',
      message: 'Could not connect or migrate the database.',
      detail: `${err.message}\n\nEnsure PostgreSQL is running and DATABASE_URL in\n${getUserEnvPath()}\nis correct.`,
      buttons: ['Open Config Folder', 'Quit'],
    });
    if (response === 0) shell.openPath(app.getPath('userData'));
    app.quit();
    return;
  }

  setSplashStatus('Initializing data (first run)…');
  await seedIfNeeded();

  setSplashStatus('Starting OSPRO SOLUTIONS server…');
  startServer();

  const port = getPortFromEnv();
  try {
    await waitForServer(port);
  } catch (err) {
    dialog.showErrorBox('Startup Failed', err.message);
    app.quit();
    return;
  }

  createMainWindow(`http://127.0.0.1:${port}`);
}

function startDev() {
  createMainWindow(CLIENT_URL);
}

app.whenReady().then(() => {
  if (isDev) {
    startDev();
  } else {
    startProduction();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      isDev ? startDev() : startProduction();
    }
  });
});

app.on('before-quit', () => {
  stopServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
