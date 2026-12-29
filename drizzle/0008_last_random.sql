CREATE TABLE `stress_test_assumptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`vehicle_id` text NOT NULL,
	`mode` text NOT NULL,
	`proxy_key` text,
	`manual_sensitivity_bps` integer,
	`manual_crisis_shock_bps` integer,
	`notes` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stress_test_assumptions_user_vehicle_idx` ON `stress_test_assumptions` (`user_id`,`vehicle_id`);--> statement-breakpoint
CREATE TABLE `stress_test_custom_crises` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`name` text NOT NULL,
	`peak_month` text NOT NULL,
	`trough_month` text NOT NULL,
	`recovery_months` integer NOT NULL,
	`msci_world_drawdown_bps` integer NOT NULL,
	`balanced_6040_drawdown_bps` integer NOT NULL,
	`bond_eur_drawdown_bps` integer NOT NULL,
	`cash_eur_drawdown_bps` integer NOT NULL,
	`gold_eur_drawdown_bps` integer NOT NULL,
	`alternatives_drawdown_bps` integer NOT NULL,
	`description` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
