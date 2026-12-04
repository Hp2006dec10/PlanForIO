'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthCard, AuthLayout, AuthSkeleton } from '@/app/components/AuthLayout';
import { useAppMessage } from '@/app/components/AppMessageProvider';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const { showAlert } = useAppMessage();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || state?.success) return;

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
      if (!res.ok || !result.success) {
        setState({ ...result, success: false });
        return;
      }

      setState(result);
      const outcome = await showAlert({
        title: 'Password reset',
        message: 'Your password has been updated. Sign in with your new password.',
        buttonLabel: 'Sign in',
      });
      if (outcome === 'acknowledged') router.replace('/login');
    } catch {
      setState({ message: 'Something went wrong. Please try again.' });
    } finally {
      setPending(false);
    }
  };

  if (state?.success) {
    return (
      <AuthCard title="Password reset" description={<p>Sign in with your new password.</p>}>
        <Link href="/login" replace className="button-primary">Sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" description={<p>Enter the 6-digit recovery code sent to <span className="break-words font-medium text-foreground">{email}</span>.</p>}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <input type="hidden" name="email" value={email} />

        <AnimatePresence>
          {state?.message && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: motionTokens.duration.fast }}
              className="rounded border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive"
            >
              <span>{state.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* OTP Input */}
        <div>
          <label htmlFor="otp" className="field-label">
            Recovery code
          </label>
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
          {state?.errors?.otp && (
            <p className="mt-1 text-sm text-destructive">{state.errors.otp[0]}</p>
          )}
        </div>

        {/* New password Input */}
        <div>
          <label htmlFor="password" className="field-label">
            New password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              placeholder="••••••••"
              className="field-control pl-9"
            />
          </div>
          {state?.errors?.password && (
            <div className="mt-1 text-sm text-destructive space-y-0.5">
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
          className="button-primary min-h-10 w-full"
        >
          {pending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Resetting password...</span>
            </>
          ) : (
            'Save password'
          )}
        </button>
      </form>
      <div className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
        <Link href="/login" className="rounded font-medium text-foreground hover:underline">Back to sign in</Link>
      </div>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<AuthSkeleton />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthLayout>
  );
}
