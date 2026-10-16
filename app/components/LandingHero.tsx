'use client';

import Link from 'next/link';
import {
  ArrowRight, Check, Clock, Sun, Moon, Shield, Layers
} from 'lucide-react';
import { motion } from 'motion/react';
import { motionTokens } from '@/lib/motionTokens';
import { useState } from 'react';

// Hero initial load entrance variants (<= 200ms snappy ease)
const heroContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

const heroItemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: motionTokens.duration.slow,
      ease: motionTokens.easing.smooth,
    },
  },
};

// Incoming scroll reveal variants
const scrollSectionVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: motionTokens.duration.slow,
      ease: motionTokens.easing.smooth,
      staggerChildren: 0.06,
    },
  },
};

const scrollCardVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: motionTokens.duration.slow,
      ease: motionTokens.easing.smooth,
    },
  },
};

export default function LandingHero() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return true;
  });

  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove('dark');
      setIsDark(false);
    } else {
      document.documentElement.classList.add('dark');
      setIsDark(true);
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-background text-foreground bg-dot-matrix antialiased selection:bg-accent selection:text-white">
      {/* Top Navigation Bar */}
      <header className="border-b border-border bg-background/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-mono font-bold text-xs">
              TF
            </div>
            <span className="text-sm font-semibold tracking-tight text-foreground">
              TaskFlow
            </span>
            <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border border-border text-muted-foreground">
              v1.0
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              aria-label="Toggle color theme"
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <Link
              href="/login"
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-2.5 py-1 rounded transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center justify-center rounded bg-primary text-primary-foreground hover:opacity-90 px-3 py-1 text-xs font-medium shadow-xs transition-opacity cursor-pointer pressable"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full space-y-20">
        {/* Hero Section */}
        <motion.div
          variants={heroContainerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-12"
        >
          {/* Main Hero Header - Left Aligned Studio Layout */}
          <div className="max-w-3xl space-y-4">
            <motion.div
              variants={heroItemVariants}
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-border bg-card/60 text-xs font-mono text-muted-foreground"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <span>Engineered with Next.js Turbopack & tweakcn tokens</span>
            </motion.div>

            <motion.h1
              variants={heroItemVariants}
              className="text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-foreground leading-[1.08]"
            >
              High-velocity task control.
              <br />
              <span className="text-muted-foreground font-normal">
                Engineered for deep focus.
              </span>
            </motion.h1>

            <motion.p
              variants={heroItemVariants}
              className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-xl"
            >
              A keyboard-first workspace combining high-density task pipelines, recurring anniversary reminders, and relational PostgreSQL integrity.
            </motion.p>

            <motion.div
              variants={heroItemVariants}
              className="pt-2 flex flex-wrap items-center gap-3"
            >
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded bg-primary text-primary-foreground hover:opacity-90 px-4 py-2 text-xs sm:text-sm font-medium shadow-xs pressable"
              >
                Start Free Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded border border-border bg-card hover:bg-muted text-foreground px-4 py-2 text-xs sm:text-sm font-medium transition-colors"
              >
                Sign In
                <span className="text-[11px] font-mono text-muted-foreground border border-border px-1 rounded">↵</span>
              </Link>
            </motion.div>
          </div>

          {/* Studio Interactive Mock Preview - Sharp Technical Card */}
          <motion.div
            variants={heroItemVariants}
            className="rounded-md border border-border bg-card shadow-xs overflow-hidden"
          >
            {/* Window Command Bar */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40 font-mono text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                <span className="h-2 w-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                <span className="h-2 w-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                <span className="ml-2 text-foreground font-medium text-[11px]">taskflow://workspace/sprint-q4</span>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="tabular-nums font-mono">3 Tasks Active</span>
                <span className="text-border">·</span>
                <span className="text-accent font-semibold">66% Done</span>
              </div>
            </div>

            {/* Task Table List View */}
            <div className="divide-y divide-border">
              {/* Row 1 - Completed */}
              <div className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-4 w-4 rounded bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </div>
                  <span className="text-xs font-mono text-muted-foreground line-through truncate">
                    TF-101: Configure tweakcn theme tokens & strict zinc palette
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                    Done
                  </span>
                  <span className="text-muted-foreground hidden sm:inline tabular-nums">14:00</span>
                </div>
              </div>

              {/* Row 2 - Active / In Progress with Accent */}
              <div className="flex items-center justify-between px-4 py-2.5 bg-muted/20 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-4 w-4 rounded border border-accent flex items-center justify-center shrink-0 text-accent">
                    <Clock className="h-2.5 w-2.5" />
                  </div>
                  <span className="text-xs font-mono text-foreground font-medium truncate">
                    TF-102: Refactor UI hierarchy with Linear & Raycast standards
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-accent/10 border border-accent/30 text-accent font-semibold">
                    In Progress
                  </span>
                  <span className="px-1.5 py-0.5 rounded border border-rose-500/30 text-rose-500 font-semibold">
                    High
                  </span>
                </div>
              </div>

              {/* Row 3 - Pending */}
              <div className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-4 w-4 rounded border border-border shrink-0" />
                  <span className="text-xs font-mono text-foreground truncate">
                    TF-103: Review automated anniversary email reminders cron
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                  <span className="px-1.5 py-0.5 rounded border border-border text-muted-foreground">
                    Pending
                  </span>
                  <span className="text-muted-foreground hidden sm:inline tabular-nums">Tomorrow</span>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>

        {/* Scroll Section 1: Core Architecture Pillars */}
        <motion.section
          variants={scrollSectionVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-40px' }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-accent font-semibold">
                Architecture
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
                Engineered for maximum signal, zero noise
              </h2>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-accent" />
              <span>3 Core Pillars</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <motion.div
              variants={scrollCardVariants}
              className="rounded-md border border-border bg-card p-4 space-y-2.5 hover:border-accent/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">01 / Organization</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border text-muted-foreground">Collections</span>
              </div>
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Zero-Friction Workspaces
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Separate tasks by client, project, or context with instant inline switching and realtime status badges.
              </p>
            </motion.div>

            <motion.div
              variants={scrollCardVariants}
              className="rounded-md border border-border bg-card p-4 space-y-2.5 hover:border-accent/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">02 / Automation</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-accent/40 text-accent">Scheduler</span>
              </div>
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Anniversary & Chrono Engine
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Special dates engine calculating exact day countdowns with automated scheduled email triggers.
              </p>
            </motion.div>

            <motion.div
              variants={scrollCardVariants}
              className="rounded-md border border-border bg-card p-4 space-y-2.5 hover:border-accent/40 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">03 / Security</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border text-muted-foreground">Relational</span>
              </div>
              <h3 className="text-sm font-semibold tracking-tight text-foreground">
                Encrypted Auth & DAL
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Relational Prisma schemas, bcrypt password hashing, and tamper-proof JWT cookies for strict data privacy.
              </p>
            </motion.div>
          </div>
        </motion.section>

        {/* Scroll Section 4: Bottom Call-To-Action Ribbon */}
        <motion.section
          variants={scrollSectionVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-40px' }}
          className="rounded-md border border-border bg-card p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="space-y-1 max-w-lg">
            <div className="flex items-center gap-2 text-xs font-mono text-accent">
              <Shield className="h-3.5 w-3.5" />
              <span>Free Forever for Personal Workspaces</span>
            </div>
            <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
              Ready to streamline your daily operations?
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Launch your workspace in seconds with automated reminders and dense task management.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <Link
              href="/signup"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded bg-primary text-primary-foreground hover:opacity-90 px-4 py-2 text-xs font-medium shadow-xs pressable"
            >
              Get Started Now
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.section>
      </main>

      {/* Footer - Minimal Studio Layout */}
      <footer className="border-t border-border py-6 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-muted-foreground">
          <div>
            &copy; {new Date().getFullYear()} TaskFlow Inc. Built for technical focus.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-foreground transition-colors">Workspace</Link>
            <Link href="/signup" className="hover:text-foreground transition-colors">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
