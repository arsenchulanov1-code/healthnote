// Browser tests: npm run test:e2e (the first time: npx playwright install chromium)
import {defineConfig, devices} from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    timezoneId: 'Asia/Almaty',
    locale: 'ru-RU',
    trace: 'off',
    serviceWorkers: 'block',   // иначе поддельный сервер не увидит запросы; тесты офлайна включают его сами
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.PW_CHROMIUM ? {executablePath: process.env.PW_CHROMIUM} : {}) },
  },
  projects: [
    {name: 'desktop', use: {...devices['Desktop Chrome']}},
    {name: 'phone', use: {...devices['Pixel 7']}},
  ],
  webServer: {command: 'node scripts/serve.mjs 4173', url: 'http://localhost:4173/', reuseExistingServer: !process.env.CI},
});
