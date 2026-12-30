PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_instrument_xray_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`scope` text NOT NULL,
	`vehicle_id` text,
	`analysis_instrument_id` text,
	`watchlist_instrument_id` text,
	`yahoo_ticker` text,
	`coverage_status` text NOT NULL,
	`stock_bps` integer,
	`bond_bps` integer,
	`cash_bps` integer,
	`other_bps` integer,
	`asset_allocation_source` text DEFAULT 'yahoo' NOT NULL,
	`pe_hundredths` integer,
	`pb_hundredths` integer,
	`pe_category_hundredths` integer,
	`pb_category_hundredths` integer,
	`top_holdings_json` text DEFAULT '[]' NOT NULL,
	`sector_weights_json` text DEFAULT '[]' NOT NULL,
	`sector_weights_source` text DEFAULT 'yahoo' NOT NULL,
	`fetched_at` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`analysis_instrument_id`) REFERENCES `analysis_instruments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`watchlist_instrument_id`) REFERENCES `watchlist_instruments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_instrument_xray_snapshots`("id", "user_id", "scope", "vehicle_id", "analysis_instrument_id", "watchlist_instrument_id", "yahoo_ticker", "coverage_status", "stock_bps", "bond_bps", "cash_bps", "other_bps", "asset_allocation_source", "pe_hundredths", "pb_hundredths", "pe_category_hundredths", "pb_category_hundredths", "top_holdings_json", "sector_weights_json", "sector_weights_source", "fetched_at", "updated_at") SELECT "id", "user_id", "scope", NULL, "analysis_instrument_id", "watchlist_instrument_id", "yahoo_ticker", "coverage_status", "stock_bps", "bond_bps", "cash_bps", "other_bps", 'yahoo', "pe_hundredths", "pb_hundredths", "pe_category_hundredths", "pb_category_hundredths", "top_holdings_json", "sector_weights_json", 'yahoo', "fetched_at", "updated_at" FROM `instrument_xray_snapshots`;--> statement-breakpoint
DROP TABLE `instrument_xray_snapshots`;--> statement-breakpoint
ALTER TABLE `__new_instrument_xray_snapshots` RENAME TO `instrument_xray_snapshots`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_xray_snapshots_user_vehicle_idx` ON `instrument_xray_snapshots` (`user_id`,`vehicle_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_xray_snapshots_user_analysis_idx` ON `instrument_xray_snapshots` (`user_id`,`analysis_instrument_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `instrument_xray_snapshots_user_watchlist_idx` ON `instrument_xray_snapshots` (`user_id`,`watchlist_instrument_id`);--> statement-breakpoint
UPDATE `instrument_xray_snapshots`
SET
	`scope` = 'vehicle',
	`vehicle_id` = (
		SELECT `ai`.`linked_vehicle_id`
		FROM `analysis_instruments` AS `ai`
		WHERE `ai`.`id` = `instrument_xray_snapshots`.`analysis_instrument_id`
			AND `ai`.`user_id` = `instrument_xray_snapshots`.`user_id`
	),
	`analysis_instrument_id` = NULL
WHERE `scope` = 'analysis'
	AND `analysis_instrument_id` IS NOT NULL
	AND EXISTS (
		SELECT 1
		FROM `analysis_instruments` AS `ai`
		WHERE `ai`.`id` = `instrument_xray_snapshots`.`analysis_instrument_id`
			AND `ai`.`user_id` = `instrument_xray_snapshots`.`user_id`
			AND `ai`.`linked_vehicle_id` IS NOT NULL
	);
