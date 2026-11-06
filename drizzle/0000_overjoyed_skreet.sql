CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`actor_id` text NOT NULL,
	`previous_value` text,
	`new_value` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `blend_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`produced_on` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`total_grams` integer NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "batch_positive" CHECK("blend_batches"."total_grams">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blend_code_org` ON `blend_batches` (`organization_id`,`code`);--> statement-breakpoint
CREATE TABLE `blend_inputs` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`lot_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`grams` integer NOT NULL,
	`release_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `blend_batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`release_id`) REFERENCES `release_decisions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "positive_input" CHECK("blend_inputs"."grams">0 AND typeof("blend_inputs"."grams")='integer')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_lot_per_batch` ON `blend_inputs` (`batch_id`,`lot_id`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`lot_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`storage_key` text NOT NULL,
	`verified` integer DEFAULT 0 NOT NULL,
	`uploaded_by` text NOT NULL,
	`verified_by` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `lots` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`code` text NOT NULL,
	`tea_type` text NOT NULL,
	`supplier` text NOT NULL,
	`origin` text NOT NULL,
	`received_at` text NOT NULL,
	`initial_grams` integer NOT NULL,
	`available_grams` integer NOT NULL,
	`qc_status` text DEFAULT 'NOT_STARTED' NOT NULL,
	`release_status` text DEFAULT 'NOT_READY' NOT NULL,
	`hold_reason` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock_nonnegative" CHECK("lots"."available_grams" >= 0 AND "lots"."available_grams" <= "lots"."initial_grams" AND "lots"."initial_grams">0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lot_code_org` ON `lots` (`organization_id`,`code`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `qc_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`lot_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`moisture` real NOT NULL,
	`sensory` integer NOT NULL,
	`contaminants` integer NOT NULL,
	`result` text NOT NULL,
	`note` text NOT NULL,
	`checked_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`checked_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `release_decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`lot_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`decision` text NOT NULL,
	`reason` text NOT NULL,
	`decided_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_role" CHECK("users"."role" IN ('ADMIN','QC','OPERATOR'))
);

--> statement-breakpoint

-- Appended to the generated initial migration before its first application.
CREATE TRIGGER qc_role BEFORE INSERT ON qc_checks BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN lots l ON l.id=NEW.lot_id WHERE u.id=NEW.checked_by AND u.organization_id=l.organization_id AND l.organization_id=NEW.organization_id AND u.role IN ('ADMIN','QC')) THEN RAISE(ABORT,'ROLE_QC') END;
END;
--> statement-breakpoint
CREATE TRIGGER qc_revoke AFTER INSERT ON qc_checks BEGIN
 UPDATE lots SET qc_status=NEW.result, release_status= CASE WHEN NEW.result='FAILED' OR hold_reason<>'' THEN 'BLOCKED' ELSE 'NOT_READY' END, updated_at=NEW.created_at WHERE id=NEW.lot_id;
END;
--> statement-breakpoint
CREATE TRIGGER document_org BEFORE INSERT ON documents BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM lots l JOIN users u ON u.id=NEW.uploaded_by WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id AND u.organization_id=l.organization_id) THEN RAISE(ABORT,'ROLE_DOCUMENT') END;
 SELECT CASE WHEN NEW.verified<>0 THEN RAISE(ABORT,'VERIFY_SEPARATELY') END;
END;
--> statement-breakpoint
CREATE TRIGGER document_verify BEFORE UPDATE OF verified ON documents BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.verified_by AND organization_id=NEW.organization_id AND role IN ('ADMIN','QC')) THEN RAISE(ABORT,'ROLE_VERIFY') END;
END;
--> statement-breakpoint
CREATE TRIGGER document_revoke AFTER INSERT ON documents BEGIN
 UPDATE lots SET release_status= CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END WHERE id=NEW.lot_id;
END;
--> statement-breakpoint
CREATE TRIGGER document_verification_revoke AFTER UPDATE OF verified ON documents BEGIN
 UPDATE lots SET release_status= CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END WHERE id=NEW.lot_id;
END;
--> statement-breakpoint
CREATE TRIGGER lot_origin_revoke AFTER UPDATE OF supplier,origin,tea_type,received_at ON lots BEGIN
 UPDATE lots SET release_status= CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER release_guard BEFORE INSERT ON release_decisions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN lots l ON l.id=NEW.lot_id WHERE u.id=NEW.decided_by AND u.organization_id=l.organization_id AND l.organization_id=NEW.organization_id AND u.role IN ('ADMIN','QC')) THEN RAISE(ABORT,'ROLE_RELEASE') END;
 SELECT CASE WHEN NEW.decision NOT IN ('RELEASED','BLOCKED','REVIEW') THEN RAISE(ABORT,'INVALID_DECISION') END;
 SELECT CASE WHEN NEW.decision='RELEASED' AND NOT EXISTS(SELECT 1 FROM lots l WHERE l.id=NEW.lot_id AND l.qc_status='PASSED' AND l.hold_reason='' AND l.available_grams>0 AND trim(l.supplier)<>'' AND trim(l.origin)<>'' AND EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified=1) AND NOT EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified<>1)) THEN RAISE(ABORT,'GATE_NOT_READY') END;
END;
--> statement-breakpoint
CREATE TRIGGER release_apply AFTER INSERT ON release_decisions BEGIN
 UPDATE lots SET release_status= CASE WHEN NEW.decision='REVIEW' THEN 'NOT_READY' ELSE NEW.decision END,hold_reason= CASE WHEN NEW.decision='BLOCKED' THEN NEW.reason ELSE '' END,updated_at=NEW.created_at WHERE id=NEW.lot_id;
END;
--> statement-breakpoint
CREATE TRIGGER batch_role BEFORE INSERT ON blend_batches BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.created_by AND organization_id=NEW.organization_id AND role IN ('ADMIN','OPERATOR')) THEN RAISE(ABORT,'ROLE_BLEND') END;
END;
--> statement-breakpoint
CREATE TRIGGER input_gate BEFORE INSERT ON blend_inputs BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM lots l JOIN blend_batches b ON b.id=NEW.batch_id JOIN release_decisions r ON r.id=NEW.release_id WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id AND b.organization_id=l.organization_id AND l.release_status='RELEASED' AND l.qc_status='PASSED' AND l.hold_reason='' AND r.lot_id=l.id AND r.decision='RELEASED' AND r.id=(SELECT id FROM release_decisions WHERE lot_id=l.id ORDER BY rowid DESC LIMIT 1) AND EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified=1) AND NOT EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified<>1)) THEN RAISE(ABORT,'GATE_NOT_RELEASED') END;
 SELECT CASE WHEN NEW.grams>(SELECT available_grams FROM lots WHERE id=NEW.lot_id) THEN RAISE(ABORT,'STOCK_EXCEEDED') END;
 SELECT CASE WHEN NEW.grams+COALESCE((SELECT sum(grams) FROM blend_inputs WHERE batch_id=NEW.batch_id),0)>(SELECT total_grams FROM blend_batches WHERE id=NEW.batch_id) THEN RAISE(ABORT,'BATCH_TOTAL') END;
END;
--> statement-breakpoint
CREATE TRIGGER input_consume AFTER INSERT ON blend_inputs BEGIN
 UPDATE lots SET available_grams=available_grams-NEW.grams,updated_at=NEW.created_at WHERE id=NEW.lot_id;
END;
--> statement-breakpoint
CREATE TRIGGER immutable_inputs_update BEFORE UPDATE ON blend_inputs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_inputs_delete BEFORE DELETE ON blend_inputs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_release_update BEFORE UPDATE ON release_decisions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_release_delete BEFORE DELETE ON release_decisions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_qc_update BEFORE UPDATE ON qc_checks BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_qc_delete BEFORE DELETE ON qc_checks BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_audit_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER immutable_audit_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;

