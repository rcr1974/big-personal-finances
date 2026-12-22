CREATE TABLE `instrument_monthly_returns` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`instrument_id` text NOT NULL,
	`year_month` text NOT NULL,
	`close_price` text,
	`return_bps` integer,
	`source` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`instrument_id`) REFERENCES `analysis_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_monthly_returns_user_instrument_month_idx` ON `instrument_monthly_returns` (`user_id`,`instrument_id`,`year_month`);