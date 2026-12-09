import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 20_000,
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ||
        'postgresql://postgres@127.0.0.1:5432/fitledger_test?schema=public',
      DIRECT_URL:
        process.env.TEST_DATABASE_URL ||
        'postgresql://postgres@127.0.0.1:5432/fitledger_test?schema=public',
      JWT_ACCESS_SECRET: 'test-access-secret-key-at-least-32-characters-long',
      JWT_REFRESH_SECRET: 'test-refresh-secret-key-at-least-32-characters-long',
      ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      SCHEDULER_ENABLED: 'false',
    },
  },
});
