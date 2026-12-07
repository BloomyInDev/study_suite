ALTER TABLE "assignments" ADD COLUMN "event_title" text;--> statement-breakpoint
-- Homework still linked keeps its course's name for the day the course leaves
-- the planning. What was already unlinked has nothing left to read it from.
UPDATE "assignments" AS a SET "event_title" = e."title" FROM "events" AS e WHERE a."event_id" = e."id";
