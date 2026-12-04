BEGIN;

ALTER TABLE "RoutineSchedule"
  ADD COLUMN "skipBehavior" TEXT NOT NULL DEFAULT 'missed',
  ADD COLUMN "totalOccurrences" INTEGER;
ALTER TABLE "RoutineOutcome" ADD COLUMN "completedOn" VARCHAR(10);

COMMIT;
