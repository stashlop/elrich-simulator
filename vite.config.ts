import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client', publicDir: '../public', envDir: '..',
  server: { port: 5173, strictPort: true, proxy: { '/socket.io': { target: 'http://localhost:8787', ws: true }, '/health': 'http://localhost:8787' } },
  build: { outDir: '../dist/client', emptyOutDir: true, assetsDir: 'build', target: 'es2022', chunkSizeWarningLimit: 1500 },
});