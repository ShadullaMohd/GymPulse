import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { resetPasswordSchema, type ResetPasswordInput } from '@fitledger/shared';
import { apiRequest, ApiClientError } from '@/services/apiClient';
import { AuthLayout } from '@/pages/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const tokenFromUrl = searchParams.get('token') || '';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: tokenFromUrl, newPassword: '' },
  });

  const onSubmit = async (values: ResetPasswordInput) => {
    setServerError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: values,
      });
      toast.success('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to reset password');
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Choose a strong password with at least 8 characters including a letter and a number."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError ? (
          <div className="rounded-xl border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
            {serverError}
          </div>
        ) : null}

        {!tokenFromUrl ? (
          <div className="space-y-1.5">
            <Label htmlFor="token">Reset Token</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
                <KeyRound className="h-4 w-4" />
              </span>
              <Input
                id="token"
                placeholder="Paste reset token"
                className="h-11 pl-10 rounded-xl"
                {...register('token')}
              />
            </div>
            {errors.token ? (
              <p className="text-xs text-tone-danger-fg">{errors.token.message}</p>
            ) : null}
          </div>
        ) : (
          <input type="hidden" {...register('token')} />
        )}

        <div className="space-y-1.5">
          <Label htmlFor="newPassword">New Password</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
              <Lock className="h-4 w-4" />
            </span>
            <Input
              id="newPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Enter new password"
              className="h-11 pl-10 pr-10 rounded-xl"
              {...register('newPassword')}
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
          {errors.newPassword ? (
            <p className="text-xs text-tone-danger-fg">{errors.newPassword.message}</p>
          ) : null}
        </div>

        <Button
          type="submit"
          className="w-full h-11 rounded-xl text-sm font-semibold"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Updating Password...' : 'Update Password'}
        </Button>

        <p className="text-center text-sm text-ink-muted">
          <Link
            to="/login"
            className="font-medium text-brand dark:text-brand-soft-fg hover:underline"
          >
            Return to Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
