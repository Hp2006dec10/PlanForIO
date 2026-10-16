'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Loader2, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

export default function LoginPage() {
  const [state, setState] = useState<FormState>(undefined);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const reduce = useReducedMotion();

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
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center bg-background bg-dot-matrix px-4 py-8 text-foreground antialiased selection:bg-accent selection:text-white">
      <div className="w-full max-w-sm">
        <motion.div
          initial={{ opacity: 0, y: reduce ? 0 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
          className="rounded-md border border-border bg-card p-6 shadow-xs"
        >
          {/* Header */}
          <div className="mb-6">
            <Link href="/" className="inline-flex items-center gap-2 mb-4 group">
              <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-mono font-bold text-xs">
                TF
              </div>
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">TaskFlow</span>
            </Link>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Sign in to workspace
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter your credentials to manage your tasks and dates.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence>
              {state?.message && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  transition={{ duration: motionTokens.duration.fast }}
                  className={`rounded border p-2.5 text-xs ${
                    state.success || state.activeOtp || state.errors?.otp
                      ? 'border-accent/40 bg-accent/10 text-accent'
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
                className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5"
              >
                Email Address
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
                  className="w-full rounded border border-border bg-background py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-sans"
                />
              </div>
              {state?.errors?.email && (
                <p className="mt-1 text-xs text-destructive">{state.errors.email[0]}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="text-xs font-mono uppercase tracking-wider text-muted-foreground"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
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
                  className="w-full rounded border border-border bg-background py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-mono"
                />
              </div>
              {state?.errors?.password && (
                <p className="mt-1 text-xs text-destructive">{state.errors.password[0]}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={pending}
              className="w-full flex items-center justify-center gap-2 rounded bg-primary text-primary-foreground hover:opacity-90 py-2 text-xs font-medium shadow-xs transition-opacity cursor-pointer disabled:opacity-50 pressable"
            >
              {pending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-border pt-4 text-center">
            <p className="text-xs text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href="/signup" className="font-medium text-foreground hover:underline">
                Create workspace
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
