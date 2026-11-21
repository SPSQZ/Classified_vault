import { defineConfig } from 'vite';

// In-memory relay store for local Wi-Fi Air-Bridge (Phone <-> PC)
interface AirBridgeSession {
  token: string;
  phoneDevice?: string;
  phoneIp?: string;
  connectedAt?: string;
  incomingFiles: Array<{ id: string; name: string; mimeType: string; size: number; dataBase64: string }>;
}

let activeSession: AirBridgeSession | null = null;

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    port: 4321,
    strictPort: true,
    host: true // Exposes on 127.0.0.1 and Local Wi-Fi for real phone pairing
  },
  plugins: [
    {
      name: 'local-airbridge-relay',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

          // 1. Register or update active PC session token
          if (url.pathname === '/api/airbridge/session' && req.method === 'POST') {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => {
              try {
                const data = JSON.parse(body);
                activeSession = {
                  token: data.token,
                  incomingFiles: []
                };
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, status: 'SESSION_INITIALIZED' }));
              } catch {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid JSON' }));
              }
            });
            return;
          }

          // 2. Phone device pairing handshake
          if (url.pathname === '/api/airbridge/pair' && req.method === 'POST') {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => {
              try {
                const data = JSON.parse(body);
                const remoteIp = req.socket.remoteAddress?.replace(/^.*:/, '') || '127.0.0.1';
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
              } catch {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Invalid JSON' }));
              }
            });
            return;
          }

          // 3. PC poll endpoint to check connection and fetch incoming files from phone
          if (url.pathname === '/api/airbridge/poll' && req.method === 'GET') {
            const token = url.searchParams.get('token');
            if (!activeSession || activeSession.token !== token) {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ active: false }));
              return;
            }

            const files = [...activeSession.incomingFiles];
            activeSession.incomingFiles = []; // Drain queue
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              active: true,
              phoneDevice: activeSession.phoneDevice || null,
              phoneIp: activeSession.phoneIp || null,
              connectedAt: activeSession.connectedAt || null,
              files
            }));
            return;
          }

          // 4. Phone file upload endpoint
          if (url.pathname === '/api/airbridge/upload' && req.method === 'POST') {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => {
              try {
                const data = JSON.parse(body);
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
              } catch {
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Upload failed' }));
              }
            });
            return;
          }

          next();
        });
      }
    }
  ],
  build: {
    target: 'esnext',
    sourcemap: true,
    outDir: 'dist'
  }
});
