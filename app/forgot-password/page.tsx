'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AuthCard, AuthLayout } from '@/app/components/AuthLayout';
import { motionTokens } from '@/lib/motionTokens';
import { FormState } from '@/lib/definitions';

export default function ForgotPasswordPage() {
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
    <AuthLayout>
      <AuthCard title="Reset your password" description={<p>Enter your email address and we’ll send you a recovery code.</p>}>
        <form onSubmit={handleSubmit} className="space-y-4">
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
                placeholder="name@example.com"
                className="field-control pl-9"
              />
            </div>
            {state?.errors?.email && (
              <p className="mt-1 text-sm text-destructive">{state.errors.email[0]}</p>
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
                <span>Sending code...</span>
              </>
            ) : (
              <>
                <span>Send recovery code</span>
              </>
            )}
          </button>
        </form>
        <div className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
          <Link href="/login" className="rounded font-medium text-foreground hover:underline">Back to sign in</Link>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
