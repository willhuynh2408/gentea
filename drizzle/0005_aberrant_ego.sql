CREATE TABLE `qc_start_events` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`lot_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

--> statement-breakpoint
CREATE TRIGGER control_start_guard BEFORE INSERT ON qc_start_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM lots WHERE id=NEW.lot_id AND organization_id=NEW.organization_id) THEN RAISE(ABORT,'CONTROL_LOT_NOT_FOUND') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u WHERE u.id=NEW.actor_id AND u.organization_id=NEW.organization_id AND u.active=1 AND CASE WHEN json_valid(u.roles_json) THEN CASE WHEN json_type(u.roles_json)='array' AND json_array_length(u.roles_json)>0 THEN EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','QC')) ELSE u.role IN ('ADMIN','QC') END ELSE u.role IN ('ADMIN','QC') END) THEN RAISE(ABORT,'ROLE_CONTROL') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=NEW.lot_id) THEN RAISE(ABORT,'LOT_ARCHIVED') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM lots WHERE id=NEW.lot_id AND qc_status='PENDING') THEN RAISE(ABORT,'CONTROL_PENDING') END;
END;
--> statement-breakpoint
CREATE TRIGGER control_start_apply AFTER INSERT ON qc_start_events BEGIN
 INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,previous_value,new_value,created_at)
 SELECT NEW.id||':audit',NEW.organization_id,'lot',NEW.lot_id,'START_CONTROL',NEW.actor_id,json_object('qc_status',qc_status,'release_status',release_status),json_object('qc_status','PENDING','release_status',CASE WHEN hold_reason<>'' THEN 'BLOCKED' ELSE 'NOT_READY' END),NEW.created_at FROM lots WHERE id=NEW.lot_id AND organization_id=NEW.organization_id;
 UPDATE lots SET qc_status='PENDING',release_status=CASE WHEN hold_reason<>'' THEN 'BLOCKED' ELSE 'NOT_READY' END,updated_at=NEW.created_at WHERE id=NEW.lot_id AND organization_id=NEW.organization_id;
END;
--> statement-breakpoint
CREATE TRIGGER control_start_immutable_update BEFORE UPDATE ON qc_start_events BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER control_start_immutable_delete BEFORE DELETE ON qc_start_events BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;

