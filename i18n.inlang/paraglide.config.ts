import { defineConfig } from '@inlang/paraglide-js';

// Shared by the Vite build and Vitest, which both run the Paraglide plugin.
export default defineConfig({
  outdir: './src/paraglide',
  strategy: ['cookie', 'baseLocale'],
  emitTsDeclarations: true,
});
