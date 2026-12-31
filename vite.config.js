import { defineConfig } from 'vite';
import netlify from '@netlify/vite-plugin';

// The Netlify plugin runs netlify/functions and a local Blobs store inside `npm run dev`,
// so the leaderboard works on your machine with its own test data.
export default defineConfig({
  // Only what the game uses: edge function emulation needs a matching Deno and takes the server down without it.
  plugins: [netlify({ edgeFunctions: { enabled: false }, images: { enabled: false } })],
  build: { chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html', privacy: 'privacy/index.html' } } },
});
