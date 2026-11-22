import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The production build is ONE html file: scripts, styles and data packs are inlined so it opens from a double-click.
export default defineConfig(({ command }) => ({
  plugins: [react(), ...(command === 'build' ? [viteSingleFile()] : [])],
  base: './',
  define: { __BUILD_DATE__: JSON.stringify(new Date().toLocaleDateString('en-CA')) },
  build: { chunkSizeWarningLimit: 6000, assetsInlineLimit: 100000000, cssCodeSplit: false },
}));
