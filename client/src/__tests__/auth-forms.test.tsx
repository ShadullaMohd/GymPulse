import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { DEFAULT_GYM_FEATURES } from '@fitledger/shared';
import { PwaProvider } from '@/contexts/PwaContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RequireFeature } from '@/routes/RequireFeature';
import * as apiClientModule from '@/services/apiClient';
import { ApiClientError, apiRequest, setCsrfToken } from '@/services/apiClient';

const mockLogin = vi.fn();
let mockAuthState = {
  user: null as null | { id: string; fullName: string; email: string | null; phone: string | null; platformRole: 'USER' | 'SUPER_ADMIN'; role: 'OWNER' | null },
  gym: null as null | { enabledFeatures: Record<string, boolean> },
  isLoading: false,
  isAuthenticated: false,
  isSuperAdmin: false,
  login: mockLogin,
  logout: vi.fn(),
  refreshProfile: vi.fn(),
  setGym: vi.fn(),
  setUser: vi.fn(),
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

function renderWithAuthProviders(initialEntry: string, element: React.ReactNode) {
  return render(
    <ThemeProvider>
      <PwaProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/" element={<div>Dashboard Home</div>} />
            <Route path="/super-admin" element={<div>Super Admin Home</div>} />
            <Route path="/guarded" element={element} />
          </Routes>
        </MemoryRouter>
      </PwaProvider>
    </ThemeProvider>,
  );
}

describe('Client API client, feature guards, LoginPage & 3-Step OTP ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockLogin.mockReset();
    setCsrfToken(null);
    mockAuthState = {
      user: null,
      gym: null,
      isLoading: false,
      isAuthenticated: false,
      isSuperAdmin: false,
      login: mockLogin,
      logout: vi.fn(),
      refreshProfile: vi.fn(),
      setGym: vi.fn(),
      setUser: vi.fn(),
    };
  });

  it('RequireFeature blocks disabled modules and renders enabled modules', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.gym = {
      enabledFeatures: { ...DEFAULT_GYM_FEATURES, whatsapp: false },
    };

    const { unmount } = renderWithAuthProviders(
      '/guarded',
      <RequireFeature feature="whatsapp">
        <div>WhatsApp Secret UI</div>
      </RequireFeature>,
    );
    expect(screen.queryByText('WhatsApp Secret UI')).not.toBeInTheDocument();
    expect(screen.getByText('Dashboard Home')).toBeInTheDocument();
    unmount();

    renderWithAuthProviders(
      '/guarded',
      <RequireFeature feature="members">
        <div>Members Module Content</div>
      </RequireFeature>,
    );
    expect(screen.getByText('Members Module Content')).toBeInTheDocument();
  });

  it('apiRequest injects CSRF on mutations, parses API errors, and deduplicates 401 refresh calls', async () => {
    setCsrfToken('csrf-token-xyz');

    const fetchMock = vi
      .fn()
      // First two parallel GETs return 401
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      )
      // Single refresh succeeds and rotates CSRF
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { csrfToken: 'rotated-csrf' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      // Two retried GETs succeed
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { item: 1 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { item: 2 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const [r1, r2] = await Promise.all([
      apiRequest<{ item: number }>('/members'),
      apiRequest<{ item: number }>('/plans'),
    ]);
    expect(r1.data.item).toBe(1);
    expect(r2.data.item).toBe(2);

    const refreshCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/refresh'));
    expect(refreshCalls).toHaveLength(1);

    // Non-JSON 502 error raises structured HTTP_ERROR & mutation includes rotated CSRF header
    fetchMock.mockResolvedValueOnce(
      new Response('Bad Gateway', { status: 502, headers: { 'content-type': 'text/plain' } }),
    );
    await expect(
      apiRequest('/members', { method: 'POST', body: { name: 'Test' } }),
    ).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });

    const lastCallHeaders = fetchMock.mock.calls.at(-1)?.[1]?.headers as Headers;
    expect(lastCallHeaders.get('X-CSRF-Token')).toBe('rotated-csrf');
  });

  it('validates LoginPage inputs, toggles password visibility, surfaces errors, and routes on login', async () => {
    renderWithAuthProviders('/login', null);

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(
      await screen.findByText('Enter your authorized email or phone number'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();

    const pwInput = screen.getByLabelText('Password');
    expect(pwInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwInput).toHaveAttribute('type', 'text');

    mockLogin.mockRejectedValueOnce(new ApiClientError(401, 'UNAUTHORIZED', 'Account suspended'));
    fireEvent.change(screen.getByLabelText('Email or Phone Number'), {
      target: { value: 'owner@gym.in' },
    });
    fireEvent.change(pwInput, { target: { value: 'Secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Account suspended')).toBeInTheDocument();

    mockLogin.mockResolvedValueOnce({
      user: {
        id: 'u1',
        fullName: 'Super Admin',
        email: 'admin@gym.in',
        phone: null,
        platformRole: 'SUPER_ADMIN',
        role: null,
      },
      gym: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByText('Super Admin Home')).toBeInTheDocument();
  });

  it('drives complete 3-step ForgotPasswordPage OTP wizard: email -> OTP verify -> change password -> login redirect', async () => {
    const apiSpy = vi.spyOn(apiClientModule, 'apiRequest');
    renderWithAuthProviders('/forgot-password', null);

    // Step 1: Invalid email check + 503 server error display + successful OTP send
    fireEvent.change(screen.getByLabelText('Registered Email'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(apiSpy).not.toHaveBeenCalled();

    apiSpy.mockRejectedValueOnce(
      new ApiClientError(503, 'EMAIL_NOT_CONFIGURED', 'Email delivery service is not configured yet.'),
    );
    fireEvent.change(screen.getByLabelText('Registered Email'), {
      target: { value: 'owner@gympulse.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not configured yet/i);

    apiSpy.mockResolvedValueOnce({ data: { sent: true, expiresInMinutes: 10 } });
    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));
    expect(await screen.findByRole('heading', { name: 'Verify email OTP' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resend OTP in \d+s/i })).toBeDisabled();

    // Step 2: Strips non-numeric chars, rejects wrong length, surfaces invalid OTP error, then verifies OTP
    const otpInput = screen.getByLabelText('6-Digit OTP') as HTMLInputElement;
    fireEvent.change(otpInput, { target: { value: '12ab3' } });
    expect(otpInput.value).toBe('123');
    fireEvent.click(screen.getByRole('button', { name: 'Verify OTP' }));
    expect(await screen.findByText('Enter the 6-digit OTP sent to your email')).toBeInTheDocument();

    apiSpy.mockRejectedValueOnce(
      new ApiClientError(400, 'BAD_REQUEST', 'Invalid OTP code. Please check your email and try again.'),
    );
    fireEvent.change(otpInput, { target: { value: '999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify OTP' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid OTP code/i);

    apiSpy.mockResolvedValueOnce({
      data: { verified: true, verificationToken: 'jwt-verified-reset-token-1234567890' },
    });
    fireEvent.change(otpInput, { target: { value: '482915' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify OTP' }));
    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();

    // Step 3: Mismatch validation + visibility toggle + password reset completion -> navigates to /login
    fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'NewPass2026' } });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'Different2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();

    apiSpy.mockResolvedValueOnce({ data: { reset: true } });
    fireEvent.change(screen.getByLabelText('Confirm New Password'), {
      target: { value: 'NewPass2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change Password' }));

    await waitFor(() => {
      expect(apiSpy).toHaveBeenLastCalledWith('/auth/reset-password', {
        method: 'POST',
        body: {
          verificationToken: 'jwt-verified-reset-token-1234567890',
          newPassword: 'NewPass2026',
        },
      });
    });
    expect(await screen.findByRole('heading', { name: 'Sign in to GymPulse' })).toBeInTheDocument();
  });
});
