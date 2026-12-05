# Planforio 🚀

The native React Native frontend lives in [`mobile/`](mobile/README.md). It follows the web app's mobile layout and connects to this same Next.js backend. See its README for phone, emulator, session, and verification instructions.

Planforio is a premium, high-aesthetic, tab-based task management application built using **Next.js**, **Tailwind CSS**, and **Prisma ORM** with a **PostgreSQL** database. It features secure email authentication utilizing secure One-Time Passwords (OTPs) and a responsive, modern light-theme user interface.

## ✨ Features

- **Dynamic Task Boards**: Create and organize custom task **Lists** (e.g., Work, Personal, Shopping).
- **Task Customization**:
  - Set Due Dates and specific Times using a detailed datetime selector.
  - Set Priority levels (`low`, `medium`, `high`) and Status tags (`pending`, `in_progress`, `completed`).
  - Search and filter tasks instantaneously.
- **Special Dates**: Track annual dates such as birthdays and anniversaries, with a countdown to each next occurrence.
- **Routine**: Schedule daily, weekly, or monthly occurrences, including multiple times per day. Run indefinitely, until an end date, or until a completion target. Choose missed, flexible postponement, or overdue behavior; track each occurrence and its history.
- **Secure Email Authentication (OTP)**:
  - Sign up/Register with email confirmation.
  - A secure, 6-digit hashed OTP is sent to the user's inbox on signup, login-unverified, and password resets.
  - Expiry checking: OTPs are hashed using `bcrypt` and automatically cleaned up from the database upon validation or expiration check.
  - Rate limiting protects against spam/refresh loop abuses.
- **Robust Route Guarding**: Next.js route protection using stateless JWT session cookies managed securely via middleware (`proxy.ts`).

---

## 🛠️ Tech Stack

- **Framework**: [Next.js (App Router)](https://nextjs.org/)
- **ORM**: [Prisma](https://www.prisma.io/)
- **Database**: [PostgreSQL](https://www.postgresql.org/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Authentication**: Custom JWT Session cookies + `bcrypt` password hashing + Gmail SMTP Nodemailer OTPs.

---

## 🚀 Getting Started

### Prerequisites

Ensure you have **Node.js** (v18+ recommended) and **npm** installed. You will also need a running **PostgreSQL** database.

### 1. Clone the repository and install dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory of the project and add your Database URL, Session Secret and SMTP credentials.

### 3. Initialize the Database

Push the database schema using Prisma:

```bash
npx prisma db push
```

### Upgrading an existing database

After deploying the version that removes email reminders, run the following SQL against the target database to remove the retired preferences while preserving saved dates and tasks.

```sql
ALTER TABLE "User" DROP COLUMN IF EXISTS "emailRemindersEnabled";
ALTER TABLE "Anniversary"
  DROP COLUMN IF EXISTS "isImportant",
  DROP COLUMN IF EXISTS "reminderTime";
```

Apply `prisma/upgrade-routine.sql` once to an existing database before running the Routine release. It adds the Routine tables and built-in collection key. Fresh databases get them through the schema push above.

For databases that already have Routine tables, also apply `prisma/upgrade-routine-patterns.sql` before starting the routine patterns release. It preserves existing schedules and outcomes with the original fixed schedule behavior. Do not rerun the initial Routine migration on an existing Routine installation.

Routine setup examples: gym uses six selected weekdays and **Mark missed**; driving school uses a daily interval, **Postpone**, and ten total completions; water uses several daily times; plants use a daily interval and **Postpone**; rent uses monthly recurrence and **Keep overdue**; guitar can end on a selected date. Flexible postponement supports one occurrence per day. Postpone moves an outstanding occurrence to tomorrow; completing late starts the next interval from the actual completion day. Monthly dates 29–31 use the last day in shorter months, then return to the original day.

Run `npm run test:routines` to verify schedule calculations, targets, postponements, history revisions, and calendar boundaries. See [the implementation plan](ROUTINE_IMPLEMENTATION_PLAN.md) for scope and rollout.

In **Routine → Schedules**, open **Calendar** beside a routine to browse its monthly activity. Completed and missed occurrences are marked separately from scheduled dates and rest days. Select a date for individual occurrence details; monthly totals and completion rate appear below. The editor uses the same calendar to preview schedule changes while preserving saved history. Completion rate excludes pending and future occurrences. No additional database migration is needed for calendar previews.

### 4. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to experience Planforio!

After a Prisma schema change, restart the dev server. `npm run dev` regenerates Prisma Client before starting Next.js.

---

## 📂 Project Structure

- `app/`: Next.js frontend pages and API routing.
  - `api/auth/`: REST endpoints for login, signup, verification, resending OTP, password-reset.
  - `api/lists/` & `api/tasks/`: REST endpoints for list and task database CRUD actions.
  - `api/routines/`: Routine schedules, occurrence views, and completion or skip actions.
  - `dashboard/`: The main interactive workspace.
- `lib/`: Utility modules, session handlers, database client singleton, validation schemas, and types.
- `prisma/`: Prisma schema file describing the relational models (`User`, `Otp`, `List`, `Task`, `Anniversary`, `Routine`, `RoutineSchedule`, `RoutineOutcome`).
- `proxy.ts`: Middleware proxy ensuring authorization for protected routes.
