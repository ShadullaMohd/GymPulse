import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  forgotPasswordSchema,
  resetPasswordFormSchema,
  verifyResetOtpSchema,
  type ForgotPasswordInput,
  type ResetPasswordFormInput,
  type VerifyResetOtpInput,
} from '@fitledger/shared';
import { apiRequest, ApiClientError } from '@/services/apiClient';
import { AuthLayout } from '@/pages/auth/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type ResetStep = 'email' | 'otp' | 'reset';

const RESEND_COOLDOWN_SECONDS = 30;

function StepIndicator({ current }: { current: ResetStep }) {
  const steps: Array<{ key: ResetStep; num: string; label: string }> = [
    { key: 'email', num: '1', label: 'Email' },
    { key: 'otp', num: '2', label: 'Verify OTP' },
    { key: 'reset', num: '3', label: 'Password' },
  ];
  const currentIdx = steps.findIndex((s) => s.key === current);

  return (
    <div className="mb-5 grid grid-cols-3 gap-2" aria-label="Password reset progress">
      {steps.map((step, idx) => {
        const isDone = idx < currentIdx;
        const isActive = idx === currentIdx;
        return (
          <div
            key={step.key}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
              isActive
                ? 'border-brand/60 bg-brand-soft text-brand-soft-fg'
                : isDone
                  ? 'border-tone-success-border bg-tone-success-bg text-tone-success-fg'
                  : 'border-line bg-surface-subtle text-ink-subtle'
            }`}
          >
            {isDone ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <span className="font-mono">{step.num}.</span>
            )}
            <span className="truncate">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function RequestOtpStep({
  initialEmail,
  onSuccess,
}: {
  initialEmail: string;
  onSuccess: (email: string) => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: initialEmail },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: values,
      });
      toast.success('If this email is registered, a 6-digit OTP has been sent.');
      onSuccess(values.email.trim().toLowerCase());
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to send OTP email');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg"
        >
          {serverError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="email">Registered Email</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
            <Mail className="h-4 w-4" />
          </span>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="owner@yourgym.in"
            className="h-11 pl-10 rounded-xl"
            {...register('email')}
          />
        </div>
        {errors.email ? (
          <p className="text-xs text-tone-danger-fg">{errors.email.message}</p>
        ) : null}
      </div>

      <Button
        type="submit"
        className="w-full h-11 rounded-xl text-sm font-semibold"
        disabled={isSubmitting}
      >
        <Send className="h-4 w-4" />
        {isSubmitting ? 'Sending OTP...' : 'Send OTP'}
      </Button>

      <p className="text-center text-sm text-ink-muted">
        Remembered your password?{' '}
        <Link
          to="/login"
          className="font-medium text-brand dark:text-brand-soft-fg hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

function VerifyOtpStep({
  email,
  onVerified,
  onChangeEmail,
}: {
  email: string;
  onVerified: (verificationToken: string) => void;
  onChangeEmail: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerifyResetOtpInput>({
    resolver: zodResolver(verifyResetOtpSchema),
    defaultValues: { email, otp: '' },
  });

  const onSubmit = async (values: VerifyResetOtpInput) => {
    setServerError(null);
    try {
      const res = await apiRequest<{ verified: boolean; verificationToken: string }>(
        '/auth/verify-reset-otp',
        {
          method: 'POST',
          body: { email, otp: values.otp.trim() },
        },
      );
      toast.success('OTP verified. Set your new password below.');
      onVerified(res.data.verificationToken);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'OTP verification failed');
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setResending(true);
    setServerError(null);
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setValue('otp', '');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success('A new 6-digit OTP has been sent to your email.');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="rounded-xl border border-tone-success-border bg-tone-success-bg px-3.5 py-2.5 text-xs text-tone-success-fg">
        If an account exists for <strong className="font-semibold">{email}</strong>, a 6-digit OTP
        valid for 10 minutes has been sent. Please check your inbox and spam folder.
      </div>

      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg"
        >
          {serverError}
        </div>
      ) : null}

      <input type="hidden" {...register('email')} />

      <div className="space-y-1.5">
        <Label htmlFor="otp">6-Digit OTP</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
            <KeyRound className="h-4 w-4" />
          </span>
          <Input
            id="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            className="h-12 pl-10 rounded-xl font-mono text-lg tracking-[0.35em]"
            {...register('otp', {
              onChange: (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
              },
            })}
          />
        </div>
        {errors.otp ? (
          <p className="text-xs text-tone-danger-fg">{errors.otp.message}</p>
        ) : null}
      </div>

      <Button
        type="submit"
        className="w-full h-11 rounded-xl text-sm font-semibold"
        disabled={isSubmitting}
      >
        <ShieldCheck className="h-4 w-4" />
        {isSubmitting ? 'Verifying OTP...' : 'Verify OTP'}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-ink-muted">
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0}
          className="inline-flex items-center gap-1.5 font-medium text-brand dark:text-brand-soft-fg hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
        </button>

        <button
          type="button"
          onClick={onChangeEmail}
          className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Change email
        </button>
      </div>
    </form>
  );
}

function SetNewPasswordStep({
  email,
  verificationToken,
  onRestart,
}: {
  email: string;
  verificationToken: string;
  onRestart: () => void;
}) {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormInput>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetPasswordFormInput) => {
    setServerError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: {
          verificationToken,
          newPassword: values.newPassword,
        },
      });
      toast.success('Password updated successfully. Please sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to change password');
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="rounded-xl border border-tone-success-border bg-tone-success-bg px-3.5 py-2.5 text-xs text-tone-success-fg">
        OTP verified for <strong className="font-semibold">{email}</strong>. Choose your new
        password below.
      </div>

      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-tone-danger-border bg-tone-danger-bg px-3.5 py-2.5 text-sm text-tone-danger-fg"
        >
          {serverError}
        </div>
      ) : null}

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
            placeholder="At least 8 chars with letter & number"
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

      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword">Confirm New Password</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle">
            <Lock className="h-4 w-4" />
          </span>
          <Input
            id="confirmPassword"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            className="h-11 pl-10 pr-10 rounded-xl"
            {...register('confirmPassword')}
          />
          <button
            type="button"
            onClick={() => setShowConfirm((prev) => !prev)}
            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-subtle hover:bg-surface-hover hover:text-ink cursor-pointer"
          >
            {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {errors.confirmPassword ? (
          <p className="text-xs text-tone-danger-fg">{errors.confirmPassword.message}</p>
        ) : null}
      </div>

      <Button
        type="submit"
        className="w-full h-11 rounded-xl text-sm font-semibold"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Updating Password...' : 'Change Password'}
      </Button>

      <div className="flex items-center justify-between pt-1 text-xs text-ink-muted">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Start over
        </button>
        <Link
          to="/login"
          className="font-medium text-brand dark:text-brand-soft-fg hover:underline"
        >
          Back to Sign In
        </Link>
      </div>
    </form>
  );
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<ResetStep>('email');
  const [email, setEmail] = useState('');
  const [verificationToken, setVerificationToken] = useState('');

  const meta =
    step === 'email'
      ? {
          title: 'Forgot your password?',
          subtitle:
            'Enter your registered email and we will send a 6-digit OTP to verify your identity.',
        }
      : step === 'otp'
        ? {
            title: 'Verify email OTP',
            subtitle: 'Enter the 6-digit verification code sent to your registered email.',
          }
        : {
            title: 'Set a new password',
            subtitle:
              'Choose a strong password with at least 8 characters including a letter and a number.',
          };

  return (
    <AuthLayout title={meta.title} subtitle={meta.subtitle}>
      <StepIndicator current={step} />

      {step === 'email' ? (
        <RequestOtpStep
          initialEmail={email}
          onSuccess={(resolvedEmail) => {
            setEmail(resolvedEmail);
            setStep('otp');
          }}
        />
      ) : null}

      {step === 'otp' ? (
        <VerifyOtpStep
          email={email}
          onVerified={(token) => {
            setVerificationToken(token);
            setStep('reset');
          }}
          onChangeEmail={() => {
            setVerificationToken('');
            setStep('email');
          }}
        />
      ) : null}

      {step === 'reset' ? (
        <SetNewPasswordStep
          email={email}
          verificationToken={verificationToken}
          onRestart={() => {
            setVerificationToken('');
            setStep('email');
          }}
        />
      ) : null}
    </AuthLayout>
  );
}
