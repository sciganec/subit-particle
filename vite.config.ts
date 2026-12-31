import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { rollupOptions: { input: { main: 'index.html', rsi: 'rsi.html', oee: 'oee.html', trit: 'trit.html', tritMeta: 'trit-meta.html' } } },
});
