import { defineConfig } from '@playwright/test';

const E2E_PORT = Number(process.env.PLAYWRIGHT_PORT) || 5199;
const E2E_HOST = process.env.PLAYWRIGHT_HOST || '127.0.0.1';
const E2E_BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://${E2E_HOST}:${E2E_PORT}`;

// UI e2e tests run against the Vite dev server with the backend fully mocked (page.route),
// so they never touch a real database. Run: npx playwright test
export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.pw\.spec\.js/,
  timeout: 120_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: E2E_BASE_URL, headless: true, viewport: { width: 1440, height: 900 } },
  webServer: {
    command: `npx vite --port ${E2E_PORT} --host ${E2E_HOST} --strictPort`,
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    // E2E_BACKEND_URL: a local backend for the specs that need one (route-error-sweep); the others mock it in-browser.
    env: {
      VITE_API_BASE_URL: '',
      VITE_EINVOICE_ENABLED: 'false',
      ...(process.env.E2E_BACKEND_URL ? { VITE_BACKEND_URL: process.env.E2E_BACKEND_URL } : {}),
    },
  },
});
