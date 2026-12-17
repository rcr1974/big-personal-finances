CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`name` text NOT NULL,
	`institution` text NOT NULL,
	`type` text NOT NULL,
	`initial_balance_cents` integer DEFAULT 0 NOT NULL,
	`start_month` text NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `annual_goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`year` integer NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`scope` text NOT NULL,
	`scope_ids_json` text DEFAULT '[]' NOT NULL,
	`target_cents` integer NOT NULL,
	`prior_accumulated_cents` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`user_id` text PRIMARY KEY DEFAULT 'local-user' NOT NULL,
	`currency` text DEFAULT 'EUR' NOT NULL,
	`anomaly_threshold_pct` integer DEFAULT 25 NOT NULL,
	`anomaly_alerts_enabled` integer DEFAULT true NOT NULL,
	`last_backup_at` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `capital_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`date` text NOT NULL,
	`year_month` text NOT NULL,
	`type` text NOT NULL,
	`source_account_id` text,
	`target_account_id` text,
	`source_vehicle_id` text,
	`target_vehicle_id` text,
	`amount_cents` integer NOT NULL,
	`is_full_liquidation` integer DEFAULT false NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`source_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `monthly_flows` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`account_id` text NOT NULL,
	`year_month` text NOT NULL,
	`income_cents` integer DEFAULT 0 NOT NULL,
	`expense_cents` integer DEFAULT 0 NOT NULL,
	`adjustment_cents` integer DEFAULT 0 NOT NULL,
	`is_closed` integer DEFAULT false NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `monthly_flows_user_account_month_idx` ON `monthly_flows` (`user_id`,`account_id`,`year_month`);--> statement-breakpoint
CREATE TABLE `valuations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`vehicle_id` text NOT NULL,
	`year_month` text NOT NULL,
	`total_value_cents` integer NOT NULL,
	`info_units` text,
	`info_unit_price_cents` integer,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `valuations_user_vehicle_month_idx` ON `valuations` (`user_id`,`vehicle_id`,`year_month`);--> statement-breakpoint
CREATE TABLE `vehicles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`name` text NOT NULL,
	`isin_or_ticker` text,
	`type` text NOT NULL,
	`institution` text NOT NULL,
	`initial_value_cents` integer DEFAULT 0 NOT NULL,
	`start_month` text NOT NULL,
	`info_units` text,
	`info_unit_price_cents` integer,
	`info_updated_at` text,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
