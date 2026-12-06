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
    }
});
