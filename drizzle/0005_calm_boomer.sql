CREATE TABLE `bucket_targets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`bucket_key` text NOT NULL,
	`target_bps` integer NOT NULL,
	`tolerance_bps` integer NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bucket_targets_user_bucket_idx` ON `bucket_targets` (`user_id`,`bucket_key`);--> statement-breakpoint
ALTER TABLE `accounts` ADD `bucket_key` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `kid_risk_level` integer;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `bucket_key` text;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `kid_risk_level` integer;