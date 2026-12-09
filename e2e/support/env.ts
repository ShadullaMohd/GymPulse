export const e2eEnv = {
  baseUrl: process.env.E2E_BASE_URL || 'http://127.0.0.1:5175',
  apiBaseUrl: process.env.E2E_API_URL || 'http://127.0.0.1:5055/api/v1',
  superAdmin: {
    email: process.env.E2E_SUPER_ADMIN_EMAIL || process.env.SUPER_ADMIN_EMAIL || 'e2e-admin@fitledger.in',
    phone: process.env.E2E_SUPER_ADMIN_PHONE || process.env.SUPER_ADMIN_PHONE || '+919000000088',
    password: process.env.E2E_SUPER_ADMIN_PASSWORD || process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin2026',
  },
  defaultOwnerPassword: process.env.E2E_DEFAULT_PASSWORD || 'FitLedger2026',
} as const;
