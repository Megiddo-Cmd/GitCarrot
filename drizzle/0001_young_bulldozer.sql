CREATE TABLE `chat_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`roomId` int NOT NULL,
	`senderId` int,
	`type` enum('text','pr_nego','system','payment') NOT NULL DEFAULT 'text',
	`body` text,
	`prTask` varchar(200),
	`prDiscount` int,
	`prLink` varchar(500),
	`prStatus` enum('pending','accepted','rejected'),
	`amount` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `chat_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `chat_rooms` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`buyerId` int NOT NULL,
	`sellerId` int NOT NULL,
	`status` enum('negotiating','reserved','completed') NOT NULL DEFAULT 'negotiating',
	`isTest` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `chat_rooms_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `donations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`ticketIssued` boolean NOT NULL DEFAULT false,
	`isTest` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `donations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feature_flags` (
	`key` varchar(50) NOT NULL,
	`displayName` varchar(100) NOT NULL,
	`unlockThreshold` int NOT NULL,
	`manualOverride` varchar(10) NOT NULL DEFAULT 'auto',
	`teaserCopy` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `feature_flags_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `octocoin_ledger` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`type` varchar(20) NOT NULL,
	`amount` int NOT NULL,
	`tradeId` int,
	`payoutStatus` varchar(20),
	`idempotencyKey` varchar(100) NOT NULL,
	`isTest` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `octocoin_ledger_id` PRIMARY KEY(`id`),
	CONSTRAINT `octocoin_ledger_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`ownerName` varchar(100),
	`title` varchar(200) NOT NULL,
	`repoUrl` varchar(300) NOT NULL,
	`repoFullName` varchar(200),
	`description` text,
	`tradeType` enum('sale','exchange','free') NOT NULL DEFAULT 'sale',
	`price` int NOT NULL DEFAULT 0,
	`exchangeCondition` text,
	`defects` text,
	`includesDomain` boolean NOT NULL DEFAULT false,
	`includesDesign` boolean NOT NULL DEFAULT false,
	`includesUsers` boolean NOT NULL DEFAULT false,
	`primaryLang` varchar(50),
	`langRatio` text,
	`lastCommitAt` timestamp,
	`todoCount` int NOT NULL DEFAULT 0,
	`licenseType` varchar(50),
	`issueCount` int NOT NULL DEFAULT 0,
	`commitTemp` int NOT NULL DEFAULT 365,
	`tags` text,
	`thumbnailUrl` varchar(500),
	`status` enum('available','reserved','transferred','donated') NOT NULL DEFAULT 'available',
	`isTest` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stars` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`projectId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stars_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `trades` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`roomId` int,
	`buyerId` int NOT NULL,
	`sellerId` int NOT NULL,
	`amount` int NOT NULL,
	`status` enum('hold','settled','refunded') NOT NULL DEFAULT 'hold',
	`isTest` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `trades_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','tester') NOT NULL DEFAULT 'user';--> statement-breakpoint
ALTER TABLE `users` ADD `githubUsername` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD `commitTemp` int DEFAULT 365 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `octocoinBalance` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `adoptionTickets` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `payoutBank` varchar(32);--> statement-breakpoint
ALTER TABLE `users` ADD `payoutAccount` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD `payoutHolder` varchar(64);