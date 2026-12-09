import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { loginSchema, type LoginInput } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';
import { ApiClientError } from '@/services/apiClient';
import { AuthLayout } from '@/pages/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const session = await login(values);
      toast.success('Welcome back to GymPulse');
      if (session.user.platformRole === 'SUPER_ADMIN') {
        navigate('/super-admin', { replace: true });
      } else {
        const target = fromPath && !fromPath.startsWith('/super-admin') ? fromPath : '/';
        navigate(target, { replace: true });
      }
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to sign in';
      setServerError(msg);
    }
  };

  return (
    <AuthLayout
      title="Sign in to GymPulse"
      subtitle="Authorized workspace access using your registered email or mobile number."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
            {serverError}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or Phone Number</Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            placeholder="owner@yourgym.in or 9876543210"
            {...register('identifier')}
          />
          {errors.identifier ? (
            <p className="text-xs text-tone-danger-fg">{errors.identifier.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-brand dark:text-brand-soft-fg hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            {...register('password')}
          />
          {errors.password ? (
            <p className="text-xs text-tone-danger-fg">{errors.password.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </Button>

        <p className="text-center text-xs text-ink-muted pt-2 border-t border-line-subtle">
          Access is invite-only. Contact your GymPulse Super Admin to authorize your email or
          mobile number.
        </p>
      </form>
    </AuthLayout>
  );
}
