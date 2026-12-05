/// <reference types="vite/client" />
// Function modules for convex-test: everything the Convex bundler would load.
export const modules = import.meta.glob([
  './**/*.ts',
  './**/*.js',
  '!./**/*.d.ts',
  '!./**/*.test.ts',
  '!./test.setup.ts',
])
