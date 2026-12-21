CREATE TABLE "email_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"org_id" uuid,
	"to_email" varchar(255) NOT NULL,
	"subject" varchar(500) NOT NULL,
	"kind" varchar(50) NOT NULL,
	"status" varchar(20) NOT NULL,
	"message_id" varchar(255),
	"smtp_response" varchar(500),
	"error" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trial_email_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"trial_end_date" date NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "require_shift_approval" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "shift_templates" ADD COLUMN "type" text;--> statement-breakpoint
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trial_email_log" ADD CONSTRAINT "trial_email_log_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trial_email_log" ADD CONSTRAINT "trial_email_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_logs_user_sent_idx" ON "email_logs" USING btree ("user_id","sent_at");--> statement-breakpoint
CREATE INDEX "email_logs_to_email_idx" ON "email_logs" USING btree ("to_email");--> statement-breakpoint
CREATE UNIQUE INDEX "trial_email_log_uniq" ON "trial_email_log" USING btree ("org_id","user_id","kind","trial_end_date");