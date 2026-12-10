import { expect, request as playwrightRequest, type APIRequestContext, type Page } from '@playwright/test';
import { e2eEnv } from './env';
import { buildProvisionGymData, type ProvisionGymData, uniqueIndianPhone } from './testData';

export interface RoleUserCredentials {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role: 'OWNER' | 'MANAGER' | 'STAFF';
}

export interface ProvisionedGymWithRoles {
  gymId: string;
  gymName: string;
  owner: RoleUserCredentials;
  manager?: RoleUserCredentials;
  staff?: RoleUserCredentials;
}

async function loginApiContext(
  ctx: APIRequestContext,
  identifier: string,
  password: string,
): Promise<string> {
  const res = await ctx.post(`${e2eEnv.apiBaseUrl}/auth/login`, {
    data: { identifier, password },
  });
  expect(res.status(), `API login failed for ${identifier}`).toBe(200);
  const body = (await res.json()) as { data: { csrfToken: string } };
  return body.data.csrfToken;
}

async function logoutApiContext(ctx: APIRequestContext, csrfToken: string): Promise<void> {
  await ctx.post(`${e2eEnv.apiBaseUrl}/auth/logout`, {
    headers: { 'X-CSRF-Token': csrfToken },
  });
}

export async function provisionGymWithRolesApi(
  ctx: APIRequestContext,
  options?: {
    label?: string;
    includeManager?: boolean;
    includeStaff?: boolean;
    disabledFeatures?: Partial<
      Record<
        'members' | 'expiries' | 'plans' | 'payments' | 'reports' | 'whatsapp' | 'auditLogs' | 'dataExport',
        boolean
      >
    >;
  },
): Promise<ProvisionedGymWithRoles> {
  const csrfToken = await loginApiContext(
    ctx,
    e2eEnv.superAdmin.email,
    e2eEnv.superAdmin.password,
  );

  const gymData: ProvisionGymData = buildProvisionGymData(options?.label ?? 'Suite');
  const features = {
    members: true,
    expiries: true,
    plans: true,
    payments: true,
    reports: true,
    whatsapp: true,
    auditLogs: true,
    dataExport: true,
    ...(options?.disabledFeatures ?? {}),
  };

  const createRes = await ctx.post(`${e2eEnv.apiBaseUrl}/super-admin/gyms`, {
    headers: { 'X-CSRF-Token': csrfToken },
    data: {
      ownerFullName: gymData.ownerFullName,
      ownerEmail: gymData.ownerEmail,
      ownerPhone: gymData.ownerPhone,
      initialPassword: gymData.initialPassword,
      gymName: gymData.gymName,
      city: gymData.city,
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      expiryThresholdDays: 7,
      subscriptionTier: 'PRO',
      subscriptionStatus: 'ACTIVE',
      enabledFeatures: features,
    },
  });
  expect(createRes.status()).toBe(201);
  const createdBody = (await createRes.json()) as {
    data: { gym: { id: string }; owner: { id: string } };
  };
  const gymId = createdBody.data.gym.id;

  const result: ProvisionedGymWithRoles = {
    gymId,
    gymName: gymData.gymName,
    owner: {
      userId: createdBody.data.owner.id,
      fullName: gymData.ownerFullName,
      email: gymData.ownerEmail,
      phone: gymData.ownerPhone,
      password: gymData.initialPassword,
      role: 'OWNER',
    },
  };

  if (options?.includeManager) {
    const email = `mgr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}@gympulse.test`;
    const phone = uniqueIndianPhone();
    const mgrRes = await ctx.post(`${e2eEnv.apiBaseUrl}/super-admin/gyms/${gymId}/users`, {
      headers: { 'X-CSRF-Token': csrfToken },
      data: {
        fullName: 'Arjun Manager',
        email,
        phone,
        password: e2eEnv.defaultOwnerPassword,
        role: 'MANAGER',
      },
    });
    expect(mgrRes.status()).toBe(201);
    const mgrBody = (await mgrRes.json()) as { data: { id: string } };
    result.manager = {
      userId: mgrBody.data.id,
      fullName: 'Arjun Manager',
      email,
      phone,
      password: e2eEnv.defaultOwnerPassword,
      role: 'MANAGER',
    };
  }

  if (options?.includeStaff) {
    const email = `staff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}@gympulse.test`;
    const phone = uniqueIndianPhone();
    const staffRes = await ctx.post(`${e2eEnv.apiBaseUrl}/super-admin/gyms/${gymId}/users`, {
      headers: { 'X-CSRF-Token': csrfToken },
      data: {
        fullName: 'Neha FrontDesk',
        email,
        phone,
        password: e2eEnv.defaultOwnerPassword,
        role: 'STAFF',
      },
    });
    expect(staffRes.status()).toBe(201);
    const staffBody = (await staffRes.json()) as { data: { id: string } };
    result.staff = {
      userId: staffBody.data.id,
      fullName: 'Neha FrontDesk',
      email,
      phone,
      password: e2eEnv.defaultOwnerPassword,
      role: 'STAFF',
    };
  }

  await logoutApiContext(ctx, csrfToken);
  return result;
}

export async function createSuiteTenant(
  options?: Parameters<typeof provisionGymWithRolesApi>[1],
): Promise<ProvisionedGymWithRoles> {
  const ctx = await playwrightRequest.newContext();
  try {
    return await provisionGymWithRolesApi(ctx, options);
  } finally {
    await ctx.dispose();
  }
}

export async function loginPageViaApi(
  page: Page,
  identifier: string,
  password: string,
  expectedLandingPath: '/' | '/super-admin' = '/',
): Promise<string> {
  await page.context().clearCookies();
  const res = await page.request.post('/api/v1/auth/login', {
    data: { identifier, password },
  });
  expect(res.status(), `Browser API login failed for ${identifier}`).toBe(200);
  const body = (await res.json()) as { data: { csrfToken: string } };
  await page.goto(expectedLandingPath);
  return body.data.csrfToken;
}
