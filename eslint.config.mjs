import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  globalIgnores(['dist/']),
  js.configs.recommended,
  {
    files: ['src/assets/js/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.mjs', 'test/**/*.mjs'],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ['src/{helpers,data}/**/*.js'],
    languageOptions: { globals: globals.node, sourceType: 'commonjs' },
  },
]);
