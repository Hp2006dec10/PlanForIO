BEGIN;

CREATE TYPE "RoutineOutcomeStatus" AS ENUM ('completed', 'skipped');

ALTER TABLE "List" ADD COLUMN "systemKey" TEXT;
CREATE UNIQUE INDEX "List_userId_systemKey_key" ON "List" ("userId", "systemKey");

CREATE TABLE "Routine" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "timeZone" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "listId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Routine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Routine_listId_fkey" FOREIGN KEY ("listId") REFERENCES "List" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Routine_listId_idx" ON "Routine" ("listId");

CREATE TABLE "RoutineSchedule" (
    "id" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "effectiveFrom" VARCHAR(10) NOT NULL,
    "startDate" VARCHAR(10) NOT NULL,
    "endDate" VARCHAR(10) NOT NULL,
    "frequency" TEXT NOT NULL,
    "interval" INTEGER NOT NULL,
    "slots" JSONB NOT NULL,
    CONSTRAINT "RoutineSchedule_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RoutineSchedule_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "Routine" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoutineSchedule_routineId_effectiveFrom_key" ON "RoutineSchedule" ("routineId", "effectiveFrom");

CREATE TABLE "RoutineOutcome" (
    "routineId" TEXT NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "time" VARCHAR(5) NOT NULL,
    "status" "RoutineOutcomeStatus" NOT NULL,
    CONSTRAINT "RoutineOutcome_pkey" PRIMARY KEY ("routineId", "date", "time"),
    CONSTRAINT "RoutineOutcome_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "Routine" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
