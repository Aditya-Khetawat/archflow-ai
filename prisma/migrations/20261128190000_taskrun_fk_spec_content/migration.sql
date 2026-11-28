-- Remove TaskRun rows whose project no longer exists (deleted before cascades existed).
DELETE FROM "TaskRun" t WHERE NOT EXISTS (SELECT 1 FROM "Project" p WHERE p."id" = t."projectId");

-- TaskRun belongs to a Project; deleting the project deletes its runs.
ALTER TABLE "TaskRun"
  ADD CONSTRAINT "TaskRun_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- runId already has a unique index; (userId, projectId) was never queried.
DROP INDEX "TaskRun_runId_idx";
DROP INDEX "TaskRun_userId_projectId_idx";
CREATE INDEX "TaskRun_projectId_idx" ON "TaskRun"("projectId");
CREATE INDEX "TaskRun_userId_createdAt_idx" ON "TaskRun"("userId", "createdAt");

-- Specs are stored in Postgres; Blob URLs remain only for older specs.
ALTER TABLE "ProjectSpec" ADD COLUMN "content" TEXT;
ALTER TABLE "ProjectSpec" ALTER COLUMN "filePath" DROP NOT NULL;
