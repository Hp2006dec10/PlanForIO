'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Loader2, ArrowLeft, KeyRound, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const reduce = useReducedMotion();

  useEffect(() => {
    if (state?.success) {
      const timer = setTimeout(() => {
        router.push('/login');
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [state, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    setPending(true);
    setState(undefined);

    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await res.json();
      setState(result);
    } catch {
      setState({ message: 'Something went wrong. Please try again.' });
    } finally {
      setPending(false);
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
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors mb-4 group"
        >
          <ArrowLeft className="h-3 w-3 group-hover:-translate-x-0.5 transition-transform" />
          Back to Sign In
        </Link>

        {/* Header */}
        <div className="mb-6">
          <div className="h-7 w-7 rounded bg-primary text-primary-foreground flex items-center justify-center font-mono font-bold text-xs mb-3">
            <KeyRound className="h-3.5 w-3.5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Choose new password
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Enter the 6-digit verification code and your new credentials.
          </p>
          <p className="font-mono text-xs text-accent mt-0.5 truncate">{email}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="email" value={email} />

          <AnimatePresence>
            {state?.message && (
              <motion.div
                initial={{ opacity: 0, y: -4, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -4, height: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
                className={`rounded border p-2.5 text-xs flex items-center gap-2 ${
                  state.success
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                    : 'border-destructive/40 bg-destructive/10 text-destructive'
                }`}
              >
                {state.success && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                <span>{state.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* OTP Input */}
          <div>
            <label htmlFor="otp" className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
              Recovery Code
            </label>
            <input
              id="otp"
              name="otp"
              type="text"
              required
              maxLength={6}
              placeholder="000000"
              pattern="\d{6}"
              className="w-full rounded border border-border bg-background py-1.5 px-3 text-center text-base font-mono font-bold tracking-widest text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors tabular-nums"
            />
            {state?.errors?.otp && (
              <p className="mt-1 text-xs text-destructive">{state.errors.otp[0]}</p>
            )}
          </div>

          {/* New Password Input */}
          <div>
            <label htmlFor="password" className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                id="password"
                name="password"
                type="password"
                required
                placeholder="••••••••"
                className="w-full rounded border border-border bg-background py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-mono"
              />
            </div>
            {state?.errors?.password && (
              <div className="mt-1 text-xs text-destructive space-y-0.5">
                {state.errors.password.map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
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
                <span>Resetting password...</span>
              </>
            ) : (
              'Save New Password'
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-background bg-dot-matrix px-4 py-8 text-foreground antialiased selection:bg-accent selection:text-white">
      <Suspense
        fallback={
          <div className="w-full max-w-sm rounded-md border border-border bg-card p-6 shadow-xs flex flex-col items-center justify-center min-h-[220px]">
            <Loader2 className="h-5 w-5 text-muted-foreground animate-spin mb-2" />
            <p className="text-muted-foreground text-xs font-mono">Loading form...</p>
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
