import { fileURLToPath } from 'node:url'; import { defineConfig } from 'vite';
const page = (f: string) => fileURLToPath(new URL(`client/${f}`, import.meta.url));
export default defineConfig({
  root: 'client', publicDir: '../public', envDir: '..',
  server: { port: 5173, strictPort: true, proxy: { '/socket.io': { target: 'http://localhost:8787', ws: true }, '/health': 'http://localhost:8787' } },
  build: { outDir: '../dist/client', emptyOutDir: true, assetsDir: 'build', target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: { index: page('index.html'), /* the landing page: server/src/static.ts decides who sees it */ welcome: page('welcome.html') }, output: { assetFileNames: a => (a.originalFileNames.some(f => /src\/welcome\/.*\.webp$/.test(f)) ? 'build/welcome/[name]-[hash][extname]' : 'build/[name]-[hash][extname]') } } },
});