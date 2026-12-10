CREATE TABLE "RoutineOccurrenceOverride" (
  "routineId" TEXT NOT NULL,
  "date" VARCHAR(10) NOT NULL,
  "time" VARCHAR(5) NOT NULL,
  "targetAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "RoutineOccurrenceOverride_pkey" PRIMARY KEY ("routineId", "date", "time"),
  CONSTRAINT "RoutineOccurrenceOverride_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "Routine"("id") ON DELETE CASCADE ON UPDATE CASCADE
);