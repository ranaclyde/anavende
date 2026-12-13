CREATE TABLE "action_keys" (
	"key" uuid PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "action_keys" ENABLE ROW LEVEL SECURITY;