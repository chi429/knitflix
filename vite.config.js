import { defineConfig } from 'vite';

// knitflix.gracelee.me: `/` = the front page, `/app/` = the toolkit,
// `/play/` = the knitting game (a preview, linked from the front page only), knitflix.html = legacy redirect. Everything under public/
// (assets/, site.webmanifest) is served as-is at the domain root.
export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        app: 'app/index.html',
        play: 'play/index.html',
        legacy: 'knitflix.html',
      },
    },
  },
  server: { port: 5173, strictPort: true, open: '/app/' },
});
