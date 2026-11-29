CREATE TABLE `journal_records` (
	`owner` text NOT NULL,
	`key` text NOT NULL,
	`document` text NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `key`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journal_owner_revision` ON `journal_records` (`owner`,`revision`);