import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
          <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
            {serverError}
          </div>
        ) : null}

        {!tokenFromUrl ? (
          <div className="space-y-1.5">
            <Label htmlFor="token">Reset Token</Label>
            <Input id="token" placeholder="Paste reset token" {...register('token')} />
            {errors.token ? <p className="text-xs text-tone-danger-fg">{errors.token.message}</p> : null}
          </div>
        ) : (
          <input type="hidden" {...register('token')} />
        )}

        <div className="space-y-1.5">
          <Label htmlFor="newPassword">New Password</Label>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Enter new password"
            {...register('newPassword')}
          />
          {errors.newPassword ? (
            <p className="text-xs text-tone-danger-fg">{errors.newPassword.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Updating Password...' : 'Update Password'}
        </Button>

        <p className="text-center text-sm text-ink-muted">
          <Link to="/login" className="font-medium text-brand dark:text-brand-soft-fg hover:underline">
            Return to Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
