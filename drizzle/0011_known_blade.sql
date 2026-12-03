CREATE TYPE "public"."termly_report_status" AS ENUM('draft', 'reviewed', 'sent');--> statement-breakpoint
CREATE TABLE "termly_kid_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kid_id" uuid NOT NULL,
	"term_id" uuid NOT NULL,
	"narrative" text,
	"report_status" "termly_report_status" DEFAULT 'draft' NOT NULL,
	"is_edited" boolean DEFAULT false NOT NULL,
	"aggregation" jsonb NOT NULL,
	"reviewed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"sent_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "termly_kid_report" ADD CONSTRAINT "termly_kid_report_kid_id_kid_id_fk" FOREIGN KEY ("kid_id") REFERENCES "public"."kid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termly_kid_report" ADD CONSTRAINT "termly_kid_report_term_id_term_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."term"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "termly_kid_report" ADD CONSTRAINT "termly_kid_report_sent_by_user_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tkr_kid_id_idx" ON "termly_kid_report" USING btree ("kid_id");--> statement-breakpoint
CREATE INDEX "tkr_term_id_idx" ON "termly_kid_report" USING btree ("term_id");--> statement-breakpoint
CREATE INDEX "tkr_sent_by_idx" ON "termly_kid_report" USING btree ("sent_by");--> statement-breakpoint
CREATE UNIQUE INDEX "termly_kid_report_kid_term_uniq" ON "termly_kid_report" USING btree ("kid_id","term_id");