import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  globalIgnores(['v1/', 'v2/', 'v3/', '_site/']),
  js.configs.recommended,
  {
    files: ['*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
]);
