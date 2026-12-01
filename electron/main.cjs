const { app, BrowserWindow, ipcMain, session } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

let activeSession = null;
let localServer = null;
let mainWindow = null;

function readJsonBody(req, maxBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function handleAirBridgeApi(req, res, url) {
  if (url.pathname === '/api/airbridge/session' && req.method === 'POST') {
    readJsonBody(req)
      .then((data) => {
        activeSession = { token: data.token, incomingFiles: [] };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, status: 'SESSION_INITIALIZED' }));
      })
      .catch(() => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      });
    return true;
  }

  if (url.pathname === '/api/airbridge/pair' && req.method === 'POST') {
    readJsonBody(req)
      .then((data) => {
        const remoteIp = (req.socket.remoteAddress || '127.0.0.1').replace(/^.*:/, '');
        if (!activeSession || activeSession.token !== data.token) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid or expired pairing token' }));
          return;
        }
        activeSession.phoneDevice = data.device || 'Mobile Browser';
        activeSession.phoneIp = remoteIp;
        activeSession.connectedAt = new Date().toISOString();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, connected: true, pcIp: req.headers.host }));
      })
      .catch(() => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      });
    return true;
  }

  if (url.pathname === '/api/airbridge/poll' && req.method === 'GET') {
    const token = url.searchParams.get('token');
    if (!activeSession || activeSession.token !== token) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ active: false }));
      return true;
    }
    const files = [...activeSession.incomingFiles];
    activeSession.incomingFiles = [];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        active: true,
        phoneDevice: activeSession.phoneDevice || null,
        phoneIp: activeSession.phoneIp || null,
        connectedAt: activeSession.connectedAt || null,
        files
      })
    );
    return true;
  }

  if (url.pathname === '/api/airbridge/upload' && req.method === 'POST') {
    readJsonBody(req)
      .then((data) => {
        if (!activeSession || activeSession.token !== data.token) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Unauthorized token' }));
          return;
        }
        activeSession.incomingFiles.push({
          id: `p2p-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
          name: data.name,
          mimeType: data.mimeType || 'application/octet-stream',
          size: data.size || 0,
          dataBase64: data.dataBase64
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, transferred: true }));
      })
      .catch(() => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Upload failed' }));
      });
    return true;
  }

  return false;
}

function startLocalServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

      if (handleAirBridgeApi(req, res, url)) {
        return;
      }

      const relPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath);

      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    const listenOnPort = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port !== 0) {
          listenOnPort(0);
        } else {
          reject(err);
        }
      });
      server.listen(port, '0.0.0.0', () => {
        const address = server.address();
        resolve({ server, port: typeof address === 'object' && address ? address.port : port });
      });
    };

    listenOnPort(4321);
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    backgroundColor: '#181818',
    autoHideMenuBar: true,
    title: 'CLASSIFIED VAULT // SENTINEL OS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault();
    }
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const url = webContents.getURL();
    if (permission === 'media' && url.startsWith('http://127.0.0.1:')) {
      callback(true);
      return;
    }
    callback(false);
  });

  const distDir = path.join(__dirname, '..', 'dist');
  const started = await startLocalServer(distDir);
  localServer = started.server;
  createWindow(started.port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(started.port);
    }
  });
});

ipcMain.on('vault-win-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('vault-win-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }
});

ipcMain.on('vault-win-close', () => {
  mainWindow?.close();
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
