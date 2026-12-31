import { defineConfig } from 'vite';
// Relative base: the build can be hosted in any sub-folder (e.g. GitHub Pages).
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
