import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@fitledger/shared';
import { apiRequest, ApiClientError } from '@/services/apiClient';
import { AuthLayout } from '@/pages/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: values,
      });
      setSubmitted(true);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Request failed');
    }
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your registered email and we will send a password reset link."
    >
      {submitted ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-tone-success-border bg-tone-success-bg p-4 text-sm text-tone-success-fg">
            If an account exists for that email address, reset instructions have been sent. Please
            check your inbox (or server logs if SMTP is not configured in development).
          </div>
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-hover"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? (
            <div className="rounded-lg border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="email">Registered Email</Label>
            <Input id="email" type="email" placeholder="owner@yourgym.in" {...register('email')} />
            {errors.email ? <p className="text-xs text-tone-danger-fg">{errors.email.message}</p> : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Sending Link...' : 'Send Reset Link'}
          </Button>

          <p className="text-center text-sm text-ink-muted">
            Remembered your password?{' '}
            <Link to="/login" className="font-medium text-brand dark:text-brand-soft-fg hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
