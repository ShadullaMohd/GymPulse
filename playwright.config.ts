import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  retries: 0,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5175',
    channel: 'chrome',
    headless: true,
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'npx tsx server/src/server.ts',
      url: 'http://127.0.0.1:5055/api/v1/health',
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'test',
        PORT: '5055',
        CLIENT_URL: 'http://127.0.0.1:5175',
        CORS_ORIGIN: 'http://127.0.0.1:5175',
        DATABASE_URL:
          process.env.TEST_DATABASE_URL ||
          'postgresql://postgres@127.0.0.1:5432/fitledger_test?schema=public',
        DIRECT_URL:
          process.env.TEST_DATABASE_URL ||
          'postgresql://postgres@127.0.0.1:5432/fitledger_test?schema=public',
        JWT_ACCESS_SECRET: 'e2e-access-secret-key-at-least-32-characters-long',
        JWT_REFRESH_SECRET: 'e2e-refresh-secret-key-at-least-32-characters-long',
        ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        COOKIE_SECURE: 'false',
        SCHEDULER_ENABLED: 'false',
        SUPER_ADMIN_NAME: 'E2E Super Admin',
        SUPER_ADMIN_EMAIL: 'e2e-admin@fitledger.in',
        SUPER_ADMIN_PHONE: '+919000000088',
        SUPER_ADMIN_PASSWORD: 'SuperAdmin2026',
      },
    },
    {
      command: 'npm run dev -w client -- --host 127.0.0.1 --port 5175 --strictPort',
      url: 'http://127.0.0.1:5175',
      reuseExistingServer: false,
      env: {
        VITE_PROXY_TARGET: 'http://127.0.0.1:5055',
      },
    },
  ],
});
