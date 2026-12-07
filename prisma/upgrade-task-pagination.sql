CREATE INDEX IF NOT EXISTS "Task_listId_createdAt_id_idx" ON "Task"("listId", "createdAt", "id");
CREATE INDEX IF NOT EXISTS "Task_userId_idx" ON "Task"("userId");
