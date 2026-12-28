import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** `vite build` makes the website in docs/. ONEFILE=1 packs all the code together for fno-radar.html. */
const one = !!process.env.ONEFILE;
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(process.env.npm_package_version ?? '') },
  plugins: [react()],
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/engine-[hash].js' } } },
  build: {
    outDir: one ? 'dist' : 'docs',
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: { output: { inlineDynamicImports: one } },
  },
});
