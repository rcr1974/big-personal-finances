CREATE TABLE `analysis_instruments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`name` text NOT NULL,
	`isin_or_ticker` text,
	`type` text NOT NULL,
	`linked_vehicle_id` text,
	`benchmark_key` text,
	`is_benchmark` integer DEFAULT false NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`linked_vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `analysis_instruments_user_benchmark_key_idx` ON `analysis_instruments` (`user_id`,`benchmark_key`);--> statement-breakpoint
CREATE TABLE `instrument_annual_returns` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`instrument_id` text NOT NULL,
	`year` integer NOT NULL,
	`return_bps` integer NOT NULL,
	`source` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`instrument_id`) REFERENCES `analysis_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_annual_returns_user_instrument_year_idx` ON `instrument_annual_returns` (`user_id`,`instrument_id`,`year`);