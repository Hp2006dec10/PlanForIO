'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, RefreshCw, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthCard, AuthLayout, AuthSkeleton } from '@/app/components/AuthLayout';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

function VerifyOtpForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const [resendStatus, setResendStatus] = useState<{ message?: string; error?: boolean }>({});
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    setPending(true);
    setState(undefined);

    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        router.push('/dashboard');
      } else {
        setState(result);
      }
    } catch {
      setState({ message: 'Something went wrong. Please try again.' });
    } finally {
      setPending(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    setResendStatus({});

    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const result = await res.json();

      if (res.ok && result.success) {
        setResendStatus({ message: result.message || 'New OTP sent to your inbox!' });
        setCountdown(60);
      } else {
        setResendStatus({ message: result.message || 'Failed to resend OTP.', error: true });
      }
    } catch {
      setResendStatus({ message: 'An unexpected error occurred.', error: true });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthCard title="Verify your email" description={<p>{searchParams.get('active') === 'true' ? 'Use the verification code already sent to ' : 'Enter the 6-digit code we sent to '}<span className="break-words font-medium text-foreground">{email}</span>.</p>}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        <AnimatePresence>
          {/* Validation Alert */}
          {state?.message && !state.success && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: motionTokens.duration.fast }}
              className="rounded border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive"
            >
              {state.message}
            </motion.div>
          )}

          {/* Resend Status Alert */}
          {resendStatus.message && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: motionTokens.duration.fast }}
              className={`rounded border p-2.5 text-sm flex items-center gap-2 ${
                resendStatus.error
                  ? 'border-destructive/40 bg-destructive/10 text-destructive'
                  : 'border-border bg-muted text-foreground'
              }`}
            >
              {!resendStatus.error && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />}
              <span>{resendStatus.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* OTP Input */}
        <div>
          <label htmlFor="otp" className="field-label">
            Verification code
          </label>
          <div className="relative">
            <input
              id="otp"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              type="text"
              required
              maxLength={6}
              placeholder="000000"
              pattern="\d{6}"
              className="field-control font-mono font-medium tracking-[0.4em] tabular-nums"
            />
          </div>
          {state?.errors?.otp && (
            <p className="mt-1 text-sm text-destructive">{state.errors.otp[0]}</p>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={pending}
          className="button-primary min-h-10 w-full"
        >
          {pending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Verifying...</span>
            </>
          ) : (
            'Verify email'
          )}
        </button>
      </form>

      {/* Resend Action */}
      <div className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
        Didn&apos;t receive code?{' '}
        <button
          type="button"
          onClick={handleResend}
          disabled={countdown > 0 || resending}
          className="text-foreground font-semibold hover:underline disabled:opacity-50 transition-colors cursor-pointer"
        >
          {resending ? (
            <span className="inline-flex items-center gap-1">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Resending...
            </span>
          ) : countdown > 0 ? (
            `Resend (${countdown}s)`
          ) : (
            'Resend code'
          )}
        </button>
      </div>
      <div className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
        <Link href="/signup" className="rounded font-medium text-foreground hover:underline">Back to sign up</Link>
      </div>
    </AuthCard>
  );
}

export default function VerifyOtpPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<AuthSkeleton />}>
        <VerifyOtpForm />
      </Suspense>
    </AuthLayout>
  );
}
