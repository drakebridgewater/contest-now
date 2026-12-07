ALTER TABLE "category_winners" DROP CONSTRAINT "category_winners_pkey";--> statement-breakpoint
ALTER TABLE "category_winners" ADD COLUMN "place" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "category_winners" ADD CONSTRAINT "category_winners_category_id_place_pk" PRIMARY KEY("category_id","place");--> statement-breakpoint
ALTER TABLE "category_winners" ADD CONSTRAINT "category_winners_category_entry" UNIQUE("category_id","entry_id");--> statement-breakpoint
ALTER TABLE "category_winners" ADD CONSTRAINT "category_winners_place" CHECK ("category_winners"."place" between 1 and 3);--> statement-breakpoint
ALTER TABLE "award_winners" DROP CONSTRAINT "award_winners_pkey";--> statement-breakpoint
ALTER TABLE "award_winners" ADD COLUMN "place" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "award_winners" ADD CONSTRAINT "award_winners_award_id_place_pk" PRIMARY KEY("award_id","place");--> statement-breakpoint
ALTER TABLE "award_winners" ADD CONSTRAINT "award_winners_award_entry" UNIQUE("award_id","entry_id");--> statement-breakpoint
ALTER TABLE "award_winners" ADD CONSTRAINT "award_winners_place" CHECK ("award_winners"."place" between 1 and 3);--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "votes" ADD COLUMN "comment_public" boolean DEFAULT false NOT NULL;
