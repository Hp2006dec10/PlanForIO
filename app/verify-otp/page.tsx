'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, ArrowLeft, RefreshCw, CheckCircle2, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

function VerifyOtpForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const reduce = useReducedMotion();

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
    <div className="w-full max-w-sm">
      <motion.div
        initial={{ opacity: 0, y: reduce ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
        className="rounded-md border border-border bg-card p-6 shadow-xs"
      >
        {/* Back Link */}
        <Link
          href="/signup"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors mb-4 group"
        >
          <ArrowLeft className="h-3 w-3 group-hover:-translate-x-0.5 transition-transform" />
          Back to Register
        </Link>

        {/* Header */}
        <div className="mb-6">
          <div className="h-7 w-7 rounded bg-primary text-primary-foreground flex items-center justify-center font-mono font-bold text-xs mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Verify email address
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {searchParams.get('active') === 'true'
              ? 'An active verification code is already pending for'
              : 'Enter the 6-digit confirmation code sent to'}
          </p>
          <p className="font-mono text-xs text-accent mt-0.5 truncate">{email}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="email" value={email} />

          <AnimatePresence>
            {/* Validation Alert */}
            {state?.message && !state.success && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
                className="rounded border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive"
              >
                {state.message}
              </motion.div>
            )}

            {/* Resend Status Alert */}
            {resendStatus.message && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
                className={`rounded border p-2.5 text-xs flex items-center gap-2 ${
                  resendStatus.error
                    ? 'border-destructive/40 bg-destructive/10 text-destructive'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                }`}
              >
                {!resendStatus.error && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                <span>{resendStatus.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* OTP Input */}
          <div>
            <label htmlFor="otp" className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 text-center">
              6-Digit Security Token
            </label>
            <div className="relative">
              <input
                id="otp"
                name="otp"
                type="text"
                required
                maxLength={6}
                placeholder="000000"
                pattern="\d{6}"
                className="w-full rounded border border-border bg-background py-2 text-center text-xl font-mono font-bold tracking-[0.35em] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors tabular-nums"
              />
            </div>
            {state?.errors?.otp && (
              <p className="mt-1 text-xs text-destructive text-center">{state.errors.otp[0]}</p>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={pending}
            className="w-full flex items-center justify-center gap-2 rounded bg-primary text-primary-foreground hover:opacity-90 py-2 text-xs font-medium shadow-xs transition-opacity cursor-pointer disabled:opacity-50 pressable"
          >
            {pending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              'Confirm Code'
            )}
          </button>
        </form>

        {/* Resend Action */}
        <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground font-mono">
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
              'Resend Token'
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-background bg-dot-matrix px-4 py-8 text-foreground antialiased selection:bg-accent selection:text-white">
      <Suspense
        fallback={
          <div className="w-full max-w-sm rounded-md border border-border bg-card p-6 shadow-xs flex flex-col items-center justify-center min-h-[220px]">
            <Loader2 className="h-5 w-5 text-muted-foreground animate-spin mb-2" />
            <p className="text-muted-foreground text-xs font-mono">Loading verification...</p>
          </div>
        }
      >
        <VerifyOtpForm />
      </Suspense>
    </div>
  );
}
