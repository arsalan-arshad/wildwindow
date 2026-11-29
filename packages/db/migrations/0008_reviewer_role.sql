-- Reviewer role for conservation sign-off (region-scoped) + taxon_region review workflow.
ALTER TABLE "app"."users" ADD COLUMN "reviewer_region" text;--> statement-breakpoint
ALTER TABLE "ref"."taxon_region" ADD COLUMN "review_status" text;--> statement-breakpoint
ALTER TABLE "ref"."taxon_region" ADD COLUMN "review_comment" text;
