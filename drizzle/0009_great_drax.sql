CREATE TABLE `catalog_options` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'local-user' NOT NULL,
	`catalog_type` text NOT NULL,
	`key` text NOT NULL,
	`label` text NOT NULL,
	`normalized_label` text NOT NULL,
	`short_label` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_system` integer DEFAULT false NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_options_user_type_key_idx` ON `catalog_options` (`user_id`,`catalog_type`,`key`);--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_options_user_type_label_idx` ON `catalog_options` (`user_id`,`catalog_type`,`normalized_label`);