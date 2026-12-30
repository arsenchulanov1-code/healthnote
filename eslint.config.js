import js from '@eslint/js';
import globals from 'globals';

const rules = {'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none'}], 'no-empty': ['error', {allowEmptyCatch: true}]};
export default [
  {ignores: ['vendor/**', 'node_modules/**', 'test-results/**', 'playwright-report/**']},
  js.configs.recommended,
  {
    files: ['assets/js/**/*.js', 'sw.js'],
    languageOptions: {ecmaVersion: 2022, sourceType: 'script', globals: {...globals.browser, ...globals.serviceworker, qrcode: 'readonly', supabase: 'readonly', HN_CLOUD: 'readonly'}},
    rules,
  },
  {files: ['assets/js/bracelet.js'], languageOptions: {sourceType: 'module'}},
  {files: ['scripts/**', 'tests/**', '*.config.js'], languageOptions: {ecmaVersion: 2022, sourceType: 'module', globals: {...globals.node, ...globals.browser}}, rules},
];
