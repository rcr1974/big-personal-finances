CREATE TABLE `watchlist_annual_returns` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`instrument_id` text NOT NULL,
	`year` integer NOT NULL,
	`return_bps` integer NOT NULL,
	`source` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `watchlist_annual_returns_user_instrument_year_idx` ON `watchlist_annual_returns` (`user_id`,`instrument_id`,`year`);--> statement-breakpoint
CREATE TABLE `watchlist_instruments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`name` text NOT NULL,
	`isin` text,
	`ticker` text,
	`morningstar_id` text,
	`type` text NOT NULL,
	`asset_manager` text,
	`ter_bps` integer,
	`benchmark_instrument_id` text,
	`benchmark_label` text,
	`linked_vehicle_id` text,
	`benchmark_key` text,
	`is_benchmark` integer DEFAULT false NOT NULL,
	`description` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`benchmark_instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`linked_vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `watchlist_instruments_user_benchmark_key_idx` ON `watchlist_instruments` (`user_id`,`benchmark_key`);--> statement-breakpoint
CREATE TABLE `watchlist_links` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`instrument_id` text NOT NULL,
	`provider` text NOT NULL,
	`label` text NOT NULL,
	`url` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `watchlist_tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`instrument_id` text NOT NULL,
	`tag` text NOT NULL,
	`normalized_tag` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `watchlist_tags_user_instrument_tag_idx` ON `watchlist_tags` (`user_id`,`instrument_id`,`normalized_tag`);--> statement-breakpoint
CREATE UNIQUE INDEX `analysis_instruments_user_linked_vehicle_idx` ON `analysis_instruments` (`user_id`,`linked_vehicle_id`);