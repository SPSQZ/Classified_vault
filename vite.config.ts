import { defineConfig } from 'vite';

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    port: 4321,
    strictPort: true,
    host: true // Exposes on 127.0.0.1 and Local Wi-Fi (e.g. 10.217.91.237) for phone testing
  },
  build: {
    target: 'esnext',
    sourcemap: true,
    outDir: 'dist'
  }
});
