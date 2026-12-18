import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    // Relative asset URLs, as "homepage": "." gave before: the files load from whichever folder
    // the site is served in. The page itself still expects /haritaankara/ (see Layout.jsx).
    base: './',
    plugins: [react()],
    server: {
        port: 3000,
        strictPort: true
    },
    build: {
        outDir: 'build'
    },
    test: {
        // r13: the suites written before it describe a year's maps on one stop; they keep that
        // setting (haritaBasinaDurak false). katalog.haritaBasina.test.js tests the site's own.
        setupFiles: ['./src/testAyarlari.js']
    }
});
