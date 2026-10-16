'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Loader2, ArrowLeft, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

export default function ForgotPasswordPage() {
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
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        setState(result);
        setTimeout(() => {
          router.push(`/reset-password?email=${encodeURIComponent(data.email as string)}${result.activeOtp ? '&active=true' : ''}`);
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
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Reset password
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter your email to receive a secure recovery code.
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
                    state.success || state.activeOtp
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-destructive/40 bg-destructive/10 text-destructive'
                  }`}
                >
                  {state.message}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Email Input */}
            <div>
              <label htmlFor="email" className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  className="w-full rounded border border-border bg-background py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-sans"
                />
              </div>
              {state?.errors?.email && (
                <p className="mt-1 text-xs text-destructive">{state.errors.email[0]}</p>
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
                  <span>Sending code...</span>
                </>
              ) : (
                <>
                  <span>Send Recovery Code</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
