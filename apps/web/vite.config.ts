import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Sur GitHub Pages, le site est servi sous /<nom-du-repo>/.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/hockey-strat/',
  plugins: [react()],
  build: { target: 'es2022', sourcemap: true },
});
