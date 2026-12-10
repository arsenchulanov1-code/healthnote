import js from '@eslint/js';
import globals from 'globals';

export default [
  {ignores: ['vendor/**', 'node_modules/**', 'test-results/**', 'playwright-report/**']},
  js.configs.recommended,
  {
    files: ['js/**/*.js', 'sw.js'],
    languageOptions: {
      ecmaVersion: 2022, sourceType: 'script',
      globals: {...globals.browser, ...globals.serviceworker, THREE: 'readonly', gsap: 'readonly', ScrollTrigger: 'readonly', Lenis: 'readonly', qrcode: 'readonly', supabase: 'readonly', HN_lib: 'readonly', HN_CLOUD: 'readonly'},
    },
    rules: {'no-unused-vars': ['warn', {args: 'none', caughtErrors: 'none'}], 'no-empty': ['error', {allowEmptyCatch: true}]},
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.{js,mjs}', 'playwright.config.js', 'eslint.config.js'],
    languageOptions: {ecmaVersion: 2022, sourceType: 'module', globals: {...globals.node, ...globals.browser}},
  },
];
