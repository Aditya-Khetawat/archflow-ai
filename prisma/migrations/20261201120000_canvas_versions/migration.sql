-- Canvas version history.
CREATE TYPE "VersionKind" AS ENUM ('MANUAL', 'AUTO', 'AI', 'RESTORE');

CREATE TABLE "CanvasVersion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" "VersionKind" NOT NULL,
    "label" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "nodeCount" INTEGER NOT NULL,
    "edgeCount" INTEGER NOT NULL,
    "contentHash" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CanvasVersion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CanvasVersion_projectId_createdAt_idx" ON "CanvasVersion"("projectId", "createdAt");

ALTER TABLE "CanvasVersion"
  ADD CONSTRAINT "CanvasVersion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
