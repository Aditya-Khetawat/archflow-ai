-- Viewer/editor roles. Existing collaborators keep editing (the default).
CREATE TYPE "CollaboratorRole" AS ENUM ('EDITOR', 'VIEWER');

ALTER TABLE "ProjectCollaborator" ADD COLUMN "role" "CollaboratorRole" NOT NULL DEFAULT 'EDITOR';
