'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthCard, AuthLayout } from '@/app/components/AuthLayout';
import styles from '@/app/components/AuthLayout.module.css';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

export default function LoginPage() {
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;

    setPending(true);
    setState(undefined);

    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        router.push('/dashboard');
      } else if (result.unverified) {
        setState(result);
        setTimeout(() => {
          router.push(`/verify-otp?email=${encodeURIComponent(data.email as string)}${result.activeOtp ? '&active=true' : ''}`);
        }, 2000);
      } else {
        setState(result);
      }
    } catch {
      setState({ message: 'Something went wrong. Please try again.' });
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout>
      <AuthCard title="Sign in to Planforio">
        <form onSubmit={handleSubmit} className={`grid gap-3 ${styles.form}`}>
          <AnimatePresence>
            {state?.message && (
              <motion.div
                role="status"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: motionTokens.duration.fast }}
                className={`rounded border p-2.5 text-sm ${
                  state.success || state.activeOtp || state.errors?.otp
                    ? 'border-border bg-muted text-foreground'
                    : 'border-destructive/40 bg-destructive/10 text-destructive'
                }`}
              >
                {state.message}
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <label
              htmlFor="email"
              className="field-label"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                id="email"
                name="email"
                type="email"
                placeholder="name@example.com"
                required
                autoComplete="email"
                defaultValue={(state as Record<string, unknown> | undefined)?.values ? String(((state as Record<string, unknown>).values as Record<string, unknown>).email || '') : ''}
                className="field-control pl-9"
              />
            </div>
            {state?.errors?.email && (
              <p className="mt-1 text-sm text-destructive">{state.errors.email[0]}</p>
            )}
          </div>

          <div>
            <div className={`mb-1.5 flex flex-wrap items-center justify-between gap-x-2 ${styles.passwordLabel}`}>
              <label
                htmlFor="password"
                className="text-sm font-medium"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="field-control pl-9"
              />
            </div>
            {state?.errors?.password && (
              <p className="mt-1 text-sm text-destructive">{state.errors.password[0]}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={pending}
            className="button-primary min-h-10 w-full"
          >
            {pending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Signing in…</span>
              </>
            ) : (
              <>
                <span>Sign in</span>
              </>
            )}
          </button>
        </form>

        <div className={`mt-3 border-t border-border pt-3 ${styles.footer}`}>
          <p className="text-sm text-muted-foreground">
            New to Planforio?{' '}
            <Link href="/signup" className="font-medium text-foreground hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
