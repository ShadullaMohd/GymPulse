import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, Lock, LockKeyhole, Mail, Smartphone } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const identifierValue = watch('identifier') || '';
  const looksLikePhone = /^[+\d][\d\s-]{2,}$/.test(identifierValue.trim());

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
      subtitle="Enter your authorized email address or 10-digit mobile number."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div className="rounded-xl border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
            {serverError}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="identifier">Email or Phone Number</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
              {looksLikePhone ? (
                <Smartphone className="h-4 w-4 text-brand dark:text-brand-soft-fg" />
              ) : (
                <Mail className="h-4 w-4" />
              )}
            </span>
            <Input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="owner@yourgym.in or 9876543210"
              className="h-11 pl-10 rounded-xl"
              {...register('identifier')}
            />
          </div>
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
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
              <Lock className="h-4 w-4" />
            </span>
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="h-11 pl-10 pr-10 rounded-xl"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-subtle hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password ? (
            <p className="text-xs text-tone-danger-fg">{errors.password.message}</p>
          ) : null}
        </div>

        <Button
          type="submit"
          className="w-full h-11 rounded-xl text-sm font-semibold shadow-sm"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
          {!isSubmitting ? <ArrowRight className="h-4 w-4" /> : null}
        </Button>

        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-muted">
          <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand dark:text-brand-soft-fg" />
          <span>
            Access is invite-only. Contact your GymPulse Super Admin to authorize your email or
            mobile number.
          </span>
        </div>
      </form>
    </AuthLayout>
  );
}
