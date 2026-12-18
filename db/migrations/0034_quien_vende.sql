ALTER TABLE "site_settings" ADD COLUMN "seller_name" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seller_tax_id" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "seller_address" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "data_fiscal_url" text;--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_seller_tax_id" CHECK ("site_settings"."seller_tax_id" ~ '^[0-9]{11}$');--> statement-breakpoint
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_data_fiscal_url" CHECK ("site_settings"."data_fiscal_url" ~ '^https?://qr\.afip\.gob\.ar/\?qr=[A-Za-z0-9_-]+$');