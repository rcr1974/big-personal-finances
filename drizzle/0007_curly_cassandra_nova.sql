CREATE TABLE `instrument_dividend_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`scope` text NOT NULL,
	`analysis_instrument_id` text,
	`watchlist_instrument_id` text,
	`yahoo_ticker` text NOT NULL,
	`currency` text,
	`from_date` text NOT NULL,
	`to_date` text NOT NULL,
	`dividends_json` text DEFAULT '[]' NOT NULL,
	`splits_json` text DEFAULT '[]' NOT NULL,
	`fetched_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`analysis_instrument_id`) REFERENCES `analysis_instruments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watchlist_instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_dividend_snapshots_user_analysis_idx` ON `instrument_dividend_snapshots` (`user_id`,`analysis_instrument_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_dividend_snapshots_user_watchlist_idx` ON `instrument_dividend_snapshots` (`user_id`,`watchlist_instrument_id`);--> statement-breakpoint
CREATE TABLE `instrument_xray_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`scope` text NOT NULL,
	`analysis_instrument_id` text,
	`watchlist_instrument_id` text,
	`yahoo_ticker` text NOT NULL,
	`coverage_status` text NOT NULL,
	`stock_bps` integer,
	`bond_bps` integer,
	`cash_bps` integer,
	`other_bps` integer,
	`pe_hundredths` integer,
	`pb_hundredths` integer,
	`pe_category_hundredths` integer,
	`pb_category_hundredths` integer,
	`top_holdings_json` text DEFAULT '[]' NOT NULL,
	`sector_weights_json` text DEFAULT '[]' NOT NULL,
	`fetched_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`analysis_instrument_id`) REFERENCES `analysis_instruments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watchlist_instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_xray_snapshots_user_analysis_idx` ON `instrument_xray_snapshots` (`user_id`,`analysis_instrument_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_xray_snapshots_user_watchlist_idx` ON `instrument_xray_snapshots` (`user_id`,`watchlist_instrument_id`);--> statement-breakpoint
ALTER TABLE `watchlist_instruments` ADD `category` text;--> statement-breakpoint
ALTER TABLE `watchlist_instruments` ADD `aum_millions` integer;--> statement-breakpoint
ALTER TABLE `watchlist_instruments` ADD `aum_currency` text;--> statement-breakpoint
ALTER TABLE `watchlist_instruments` ADD `dividend_yield_bps` integer;