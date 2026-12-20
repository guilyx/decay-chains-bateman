import { defineConfig } from 'vitest/config';

// base './' keeps asset URLs relative, so the build works on GitHub Pages
// (/decay-chains-bateman/) and from disk. The chain files live in ../ and
// ../chains/ (shared with the C++ CLI), so dev mode may read the parent folder.
export default defineConfig({
  base: './',
  server: { fs: { allow: ['..'] } },
  build: { outDir: 'dist', target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
