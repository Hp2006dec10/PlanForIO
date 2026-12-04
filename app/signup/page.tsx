'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, User, Lock, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthCard, AuthLayout } from '@/app/components/AuthLayout';
import styles from '@/app/components/AuthLayout.module.css';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

export default function SignupPage() {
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
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        router.push(`/verify-otp?email=${encodeURIComponent(data.email as string)}`);
      } else if (result.activeOtp) {
        setState(result);
        setTimeout(() => {
          router.push(`/verify-otp?email=${encodeURIComponent(data.email as string)}&active=true`);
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
      <AuthCard title="Create an account">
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
                  state.success || state.activeOtp
                    ? 'border-border bg-muted text-foreground'
                    : 'border-destructive/40 bg-destructive/10 text-destructive'
                }`}
              >
                {state.message}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Name Input */}
          <div>
            <label htmlFor="name" className="field-label">
              Full name
            </label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                id="name"
                name="name"
                type="text"
                required
                autoComplete="name"
                placeholder="Alex Mercer"
                className="field-control pl-9"
              />
            </div>
            {state?.errors?.name && (
              <p className="mt-1 text-sm text-destructive">{state.errors.name[0]}</p>
            )}
          </div>

          {/* Email Input */}
          <div>
            <label htmlFor="email" className="field-label">
              Email address
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="name@example.com"
                className="field-control pl-9"
              />
            </div>
            {state?.errors?.email && (
              <p className="mt-1 text-sm text-destructive">{state.errors.email[0]}</p>
            )}
          </div>

          {/* Password Input */}
          <div>
            <label htmlFor="password" className="field-label">
              Password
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
                {state.errors.password.map((error, index) => (
                  <p key={index}>• {error}</p>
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
                <span>Creating account…</span>
              </>
            ) : (
              <>
                <span>Create account</span>
              </>
            )}
          </button>
        </form>

        {/* Login link */}
        <div className={`mt-3 border-t border-border pt-3 ${styles.footer}`}>
          <p className="text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-foreground hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
