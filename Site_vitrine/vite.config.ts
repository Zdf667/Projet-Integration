import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        catalogue: new URL('./catalogue.html', import.meta.url).pathname,
        ajouter: new URL('./ajouter.html', import.meta.url).pathname,
      },
    },
  },
});