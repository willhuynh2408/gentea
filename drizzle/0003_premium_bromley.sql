CREATE TABLE `integration_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`scope` text NOT NULL,
	`revoked` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `integration_keys_token_hash_unique` ON `integration_keys` (`token_hash`);--> statement-breakpoint
CREATE TABLE `integration_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`payload` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`locked_at` text,
	`sent_at` text,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `integration_settings` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`endpoint` text DEFAULT '' NOT NULL,
	`secret` text DEFAULT '' NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `notification_reads` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`user_id` text NOT NULL,
	`notification_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `read_notification` ON `notification_reads` (`user_id`,`notification_id`);--> statement-breakpoint
CREATE TABLE `organization_settings` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`moisture_max` real DEFAULT 7 NOT NULL,
	`required_document_types` text DEFAULT '["SOURCE"]' NOT NULL,
	`criteria` text DEFAULT '[]' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `portal_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` text NOT NULL,
	`revoked` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `portal_tokens_token_hash_unique` ON `portal_tokens` (`token_hash`);--> statement-breakpoint
CREATE TABLE `supplier_intakes` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`supplier_id` text NOT NULL,
	`code` text NOT NULL,
	`tea_type` text NOT NULL,
	`origin` text NOT NULL,
	`received_at` text NOT NULL,
	`weight_grams` integer NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`lot_id` text,
	`decision_reason` text,
	`decided_by` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `intake_supplier_code` ON `supplier_intakes` (`organization_id`,`supplier_id`,`code`);--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`region` text NOT NULL,
	`contact_information` text DEFAULT '' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `supplier_name_org` ON `suppliers` (`organization_id`,`name`);--> statement-breakpoint
CREATE TABLE `trace_shares` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`revoked` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trace_shares_token_hash_unique` ON `trace_shares` (`token_hash`);--> statement-breakpoint
CREATE TABLE `blend_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`revision` integer NOT NULL,
	`expected_revision` integer NOT NULL,
	`reason` text NOT NULL,
	`name` text NOT NULL,
	`inputs_json` text NOT NULL,
	`total_grams` integer NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`batch_id`) REFERENCES `blend_batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "revision_next" CHECK("blend_revisions"."revision"="blend_revisions"."expected_revision"+1),
	CONSTRAINT "revision_inputs_json" CHECK(json_valid("blend_revisions"."inputs_json")),
	CONSTRAINT "revision_total_positive" CHECK("blend_revisions"."total_grams">0 AND typeof("blend_revisions"."total_grams")='integer')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `batch_revision_unique` ON `blend_revisions` (`batch_id`,`revision`);--> statement-breakpoint
CREATE TABLE `finished_lots` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`batch_revision` integer NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`grams` integer NOT NULL,
	`notes` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`batch_id`) REFERENCES `blend_batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "finished_positive" CHECK("finished_lots"."grams">0 AND typeof("finished_lots"."grams")='integer')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finished_code_org` ON `finished_lots` (`organization_id`,`code`);--> statement-breakpoint
CREATE TABLE `lot_lifecycle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`lot_id` text NOT NULL,
	`action` text NOT NULL,
	`reason` text NOT NULL,
	`actor_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_lifecycle_action" CHECK("lot_lifecycle_events"."action" IN ('ARCHIVE','RESTORE'))
);
--> statement-breakpoint
CREATE TABLE `production_stages` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`stage` text NOT NULL,
	`note` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`batch_id`) REFERENCES `blend_batches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_production_stage" CHECK("production_stages"."stage" IN ('RECEIPT','BLENDING','DRYING','PACKING'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `batch_stage_unique` ON `production_stages` (`batch_id`,`stage`);--> statement-breakpoint
ALTER TABLE `documents` ADD `document_type` text DEFAULT 'SOURCE' NOT NULL;--> statement-breakpoint
ALTER TABLE `qc_checks` ADD `policy_version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `qc_checks` ADD `extra_results` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `roles_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `active` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
-- COMPLETION_GUARDS
--> statement-breakpoint
DROP TRIGGER qc_role;
--> statement-breakpoint
-- Appended to the generated initial migration before its first application.
CREATE TRIGGER qc_role BEFORE INSERT ON qc_checks BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN lots l ON l.id=NEW.lot_id WHERE u.id=NEW.checked_by AND u.organization_id=l.organization_id AND l.organization_id=NEW.organization_id AND (u.active=1 AND (u.role IN ('ADMIN','QC') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','QC'))))) THEN RAISE(ABORT,'ROLE_QC') END;
END;
--> statement-breakpoint
DROP TRIGGER document_org;
--> statement-breakpoint
CREATE TRIGGER document_org BEFORE INSERT ON documents BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM lots l JOIN users u ON u.id=NEW.uploaded_by WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id AND u.organization_id=l.organization_id AND u.active=1) THEN RAISE(ABORT,'ROLE_DOCUMENT') END;
 SELECT CASE WHEN NEW.verified<>0 THEN RAISE(ABORT,'VERIFY_SEPARATELY') END;
END;
--> statement-breakpoint
DROP TRIGGER document_verify;
--> statement-breakpoint
CREATE TRIGGER document_verify BEFORE UPDATE OF verified ON documents BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.verified_by AND organization_id=NEW.organization_id AND (active=1 AND (role IN ('ADMIN','QC') OR EXISTS(SELECT 1 FROM json_each(roles_json) WHERE value IN ('ADMIN','QC'))))) THEN RAISE(ABORT,'ROLE_VERIFY') END;
END;
--> statement-breakpoint
DROP TRIGGER release_guard;
--> statement-breakpoint
CREATE TRIGGER release_guard BEFORE INSERT ON release_decisions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN lots l ON l.id=NEW.lot_id WHERE u.id=NEW.decided_by AND u.organization_id=l.organization_id AND l.organization_id=NEW.organization_id AND (u.active=1 AND (u.role IN ('ADMIN','QC') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','QC'))))) THEN RAISE(ABORT,'ROLE_RELEASE') END;
 SELECT CASE WHEN NEW.decision NOT IN ('RELEASED','BLOCKED','REVIEW') THEN RAISE(ABORT,'INVALID_DECISION') END;
 SELECT CASE WHEN NEW.decision='RELEASED' AND NOT EXISTS(SELECT 1 FROM lots l WHERE l.id=NEW.lot_id AND l.qc_status='PASSED' AND l.hold_reason='' AND l.available_grams>0 AND trim(l.supplier)<>'' AND trim(l.origin)<>'' AND EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified=1) AND NOT EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified<>1)) THEN RAISE(ABORT,'GATE_NOT_READY') END;
END;
--> statement-breakpoint
DROP TRIGGER batch_role;
--> statement-breakpoint
CREATE TRIGGER batch_role BEFORE INSERT ON blend_batches BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users WHERE id=NEW.created_by AND organization_id=NEW.organization_id AND (active=1 AND (role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(roles_json) WHERE value IN ('ADMIN','OPERATOR'))))) THEN RAISE(ABORT,'ROLE_BLEND') END;
END;
--> statement-breakpoint
DROP TRIGGER input_gate;
--> statement-breakpoint
CREATE TRIGGER input_gate BEFORE INSERT ON blend_inputs BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM lots l JOIN blend_batches b ON b.id=NEW.batch_id JOIN release_decisions r ON r.id=NEW.release_id WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id AND b.organization_id=l.organization_id AND l.release_status='RELEASED' AND l.qc_status='PASSED' AND l.hold_reason='' AND r.lot_id=l.id AND r.decision='RELEASED' AND r.id=(SELECT id FROM release_decisions WHERE lot_id=l.id ORDER BY rowid DESC LIMIT 1) AND EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified=1) AND NOT EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified<>1)) THEN RAISE(ABORT,'GATE_NOT_RELEASED') END;
 SELECT CASE WHEN NEW.grams>(SELECT available_grams FROM lots WHERE id=NEW.lot_id) THEN RAISE(ABORT,'STOCK_EXCEEDED') END;
 SELECT CASE WHEN NEW.grams+COALESCE((SELECT sum(grams) FROM blend_inputs WHERE batch_id=NEW.batch_id),0)>(SELECT total_grams FROM blend_batches WHERE id=NEW.batch_id) THEN RAISE(ABORT,'BATCH_TOTAL') END;
END;
--> statement-breakpoint
CREATE VIEW policy_ready_lots AS SELECT l.id,l.organization_id FROM lots l LEFT JOIN organization_settings s ON s.organization_id=l.organization_id
 WHERE l.qc_status='PASSED' AND l.hold_reason='' AND trim(l.origin)<>'' AND trim(l.supplier)<>''
 AND EXISTS(SELECT 1 FROM qc_checks q WHERE q.lot_id=l.id AND q.rowid=(SELECT max(q2.rowid) FROM qc_checks q2 WHERE q2.lot_id=l.id) AND q.result='PASSED' AND q.policy_version=COALESCE(s.version,1))
 AND NOT EXISTS(SELECT 1 FROM json_each(COALESCE(s.required_document_types,'["SOURCE"]')) t WHERE NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.document_type=t.value AND d.verified=1))
 AND NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.verified<>1)
 AND NOT EXISTS(SELECT 1 FROM lot_lifecycle_events e WHERE e.lot_id=l.id AND e.rowid=(SELECT max(e2.rowid) FROM lot_lifecycle_events e2 WHERE e2.lot_id=l.id) AND e.action='ARCHIVE');
--> statement-breakpoint
CREATE TRIGGER policy_release_guard BEFORE INSERT ON release_decisions WHEN NEW.decision='RELEASED' BEGIN SELECT RAISE(ABORT,'GATE_POLICY') WHERE NOT EXISTS(SELECT 1 FROM policy_ready_lots WHERE id=NEW.lot_id); END;
--> statement-breakpoint
CREATE TRIGGER policy_input_guard BEFORE INSERT ON blend_inputs BEGIN SELECT RAISE(ABORT,'GATE_POLICY') WHERE NOT EXISTS(SELECT 1 FROM policy_ready_lots WHERE id=NEW.lot_id); END;
--> statement-breakpoint
CREATE TRIGGER qc_policy_guard BEFORE INSERT ON qc_checks BEGIN
 SELECT RAISE(ABORT,'QC_POLICY_VERSION') WHERE NEW.policy_version<>COALESCE((SELECT version FROM organization_settings WHERE organization_id=NEW.organization_id),1);
 SELECT RAISE(ABORT,'QC_RESULT_INVALID') WHERE NEW.result='PASSED' AND (NEW.moisture<0 OR NEW.moisture>COALESCE((SELECT moisture_max FROM organization_settings WHERE organization_id=NEW.organization_id),7) OR NEW.sensory<>1 OR NEW.contaminants<>1);
 SELECT RAISE(ABORT,'QC_CRITERIA_REQUIRED') WHERE NEW.result='PASSED' AND EXISTS(SELECT 1 FROM organization_settings s,json_each(s.criteria) c WHERE s.organization_id=NEW.organization_id AND ((json_extract(c.value,'$.required')=1 AND json_type(NEW.extra_results,'$.'||json_extract(c.value,'$.id')) IS NULL) OR (json_type(NEW.extra_results,'$.'||json_extract(c.value,'$.id')) IS NOT NULL AND ((json_extract(c.value,'$.kind')='boolean' AND json_type(NEW.extra_results,'$.'||json_extract(c.value,'$.id'))<>'true') OR (json_extract(c.value,'$.kind')='number' AND (json_type(NEW.extra_results,'$.'||json_extract(c.value,'$.id')) NOT IN ('integer','real') OR json_extract(NEW.extra_results,'$.'||json_extract(c.value,'$.id'))>json_extract(c.value,'$.max')))))));
END;
--> statement-breakpoint
CREATE TRIGGER settings_insert_revoke AFTER INSERT ON organization_settings BEGIN UPDATE lots SET qc_status='NOT_STARTED',release_status=iif(hold_reason<>'','BLOCKED','NOT_READY'),updated_at=NEW.updated_at WHERE organization_id=NEW.organization_id; END;
--> statement-breakpoint
CREATE TRIGGER settings_update_revoke AFTER UPDATE ON organization_settings BEGIN UPDATE lots SET qc_status='NOT_STARTED',release_status=iif(hold_reason<>'','BLOCKED','NOT_READY'),updated_at=NEW.updated_at WHERE organization_id=NEW.organization_id; END;
--> statement-breakpoint
CREATE TRIGGER settings_version_guard BEFORE UPDATE ON organization_settings BEGIN SELECT RAISE(ABORT,'POLICY_VERSION_CONFLICT') WHERE NEW.version<>OLD.version+1; END;
--> statement-breakpoint
CREATE TRIGGER last_admin_guard BEFORE UPDATE OF active,role,roles_json ON users WHEN OLD.active=1 AND (OLD.role='ADMIN' OR EXISTS(SELECT 1 FROM json_each(OLD.roles_json) WHERE value='ADMIN')) AND (NEW.active=0 OR (NEW.role<>'ADMIN' AND NOT EXISTS(SELECT 1 FROM json_each(NEW.roles_json) WHERE value='ADMIN'))) BEGIN
 SELECT RAISE(ABORT,'LAST_ADMIN') WHERE NOT EXISTS(SELECT 1 FROM users u WHERE u.organization_id=OLD.organization_id AND u.id<>OLD.id AND u.active=1 AND (u.role='ADMIN' OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value='ADMIN')));
END;

--> statement-breakpoint
CREATE VIEW operation_current_inputs AS
 SELECT i.batch_id,i.organization_id,i.lot_id,i.grams,i.release_id FROM blend_inputs i WHERE NOT EXISTS(SELECT 1 FROM blend_revisions r WHERE r.batch_id=i.batch_id)
 UNION ALL
 SELECT r.batch_id,r.organization_id,json_extract(j.value,'$.lot_id'),json_extract(j.value,'$.grams'),json_extract(j.value,'$.release_id') FROM blend_revisions r,json_each(r.inputs_json) j WHERE r.revision=(SELECT max(r2.revision) FROM blend_revisions r2 WHERE r2.batch_id=r.batch_id);
--> statement-breakpoint
CREATE VIEW operation_archived_lots AS SELECT e.lot_id FROM lot_lifecycle_events e WHERE e.rowid=(SELECT max(e2.rowid) FROM lot_lifecycle_events e2 WHERE e2.lot_id=e.lot_id) AND e.action='ARCHIVE';
--> statement-breakpoint
CREATE TRIGGER lifecycle_guard BEFORE INSERT ON lot_lifecycle_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN lots l ON l.organization_id=u.organization_id WHERE u.id=NEW.actor_id AND l.id=NEW.lot_id AND l.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR')))) THEN RAISE(ABORT,'ROLE_LIFECYCLE') END;
 SELECT CASE WHEN length(trim(NEW.reason))=0 THEN RAISE(ABORT,'REASON_REQUIRED') END;
 SELECT CASE WHEN (NEW.action='ARCHIVE' AND EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=NEW.lot_id)) OR (NEW.action='RESTORE' AND NOT EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=NEW.lot_id)) THEN RAISE(ABORT,'LIFECYCLE_CONFLICT') END;
END;
--> statement-breakpoint
CREATE TRIGGER lifecycle_apply AFTER INSERT ON lot_lifecycle_events BEGIN
 UPDATE lots SET release_status= CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END,updated_at=NEW.created_at WHERE id=NEW.lot_id;
 INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES(NEW.id||':audit',NEW.organization_id,'lot',NEW.lot_id,NEW.action,NEW.actor_id,json_object('reason',NEW.reason));
END;
--> statement-breakpoint
CREATE TRIGGER archived_release_guard BEFORE INSERT ON release_decisions WHEN NEW.decision='RELEASED' BEGIN SELECT CASE WHEN EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=NEW.lot_id) THEN RAISE(ABORT,'LOT_ARCHIVED') END; END;
--> statement-breakpoint
CREATE TRIGGER archived_input_guard BEFORE INSERT ON blend_inputs BEGIN SELECT CASE WHEN EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=NEW.lot_id) THEN RAISE(ABORT,'LOT_ARCHIVED') END; END;
--> statement-breakpoint
CREATE TRIGGER original_input_closed BEFORE INSERT ON blend_inputs WHEN EXISTS(SELECT 1 FROM blend_revisions WHERE batch_id=NEW.batch_id) OR EXISTS(SELECT 1 FROM production_stages WHERE batch_id=NEW.batch_id) BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER revision_guard BEFORE INSERT ON blend_revisions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN blend_batches b ON b.organization_id=u.organization_id WHERE u.id=NEW.created_by AND b.id=NEW.batch_id AND b.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR')))) THEN RAISE(ABORT,'ROLE_REVISION') END;
 SELECT CASE WHEN length(trim(NEW.reason))=0 OR length(trim(NEW.name))=0 THEN RAISE(ABORT,'REASON_REQUIRED') END;
 SELECT CASE WHEN NEW.expected_revision<>COALESCE((SELECT max(revision) FROM blend_revisions WHERE batch_id=NEW.batch_id),0) OR NEW.revision<>NEW.expected_revision+1 THEN RAISE(ABORT,'REVISION_CONFLICT') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM production_stages WHERE batch_id=NEW.batch_id) OR EXISTS(SELECT 1 FROM finished_lots WHERE batch_id=NEW.batch_id) THEN RAISE(ABORT,'PRODUCTION_STARTED') END;
 SELECT CASE WHEN json_type(NEW.inputs_json)<>'array' OR json_array_length(NEW.inputs_json)<1 OR json_array_length(NEW.inputs_json)>30 OR EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j WHERE json_type(j.value,'$.lot_id')<>'text' OR json_type(j.value,'$.release_id')<>'text' OR json_type(j.value,'$.grams')<>'integer' OR json_extract(j.value,'$.grams')<=0 OR json_type(j.value,'$.lot_id') IS NULL OR json_type(j.value,'$.release_id') IS NULL OR json_type(j.value,'$.grams') IS NULL) THEN RAISE(ABORT,'INVALID_REVISION_INPUT') END;
 SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.inputs_json))<>(SELECT count(DISTINCT json_extract(value,'$.lot_id')) FROM json_each(NEW.inputs_json)) THEN RAISE(ABORT,'DUPLICATE_REVISION_INPUT') END;
 SELECT CASE WHEN NEW.total_grams<>(SELECT sum(json_extract(value,'$.grams')) FROM json_each(NEW.inputs_json)) THEN RAISE(ABORT,'BATCH_TOTAL') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j WHERE NOT EXISTS(SELECT 1 FROM lots l JOIN release_decisions r ON r.id=json_extract(j.value,'$.release_id') WHERE l.id=json_extract(j.value,'$.lot_id') AND l.organization_id=NEW.organization_id AND r.lot_id=l.id AND r.organization_id=l.organization_id AND r.decision='RELEASED')) THEN RAISE(ABORT,'GATE_REVISION_TENANT') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j JOIN operation_current_inputs c ON c.batch_id=NEW.batch_id AND c.lot_id=json_extract(j.value,'$.lot_id') WHERE json_extract(j.value,'$.grams')<=c.grams AND json_extract(j.value,'$.release_id')<>c.release_id) THEN RAISE(ABORT,'HISTORY_IMMUTABLE') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j WHERE json_extract(j.value,'$.grams')>COALESCE((SELECT grams FROM operation_current_inputs c WHERE c.batch_id=NEW.batch_id AND c.lot_id=json_extract(j.value,'$.lot_id')),0) AND NOT EXISTS(SELECT 1 FROM policy_ready_lots p WHERE p.id=json_extract(j.value,'$.lot_id') AND p.organization_id=NEW.organization_id)) THEN RAISE(ABORT,'GATE_POLICY_NOT_READY') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j JOIN lots l ON l.id=json_extract(j.value,'$.lot_id') WHERE json_extract(j.value,'$.grams')>COALESCE((SELECT grams FROM operation_current_inputs c WHERE c.batch_id=NEW.batch_id AND c.lot_id=l.id),0) AND (l.release_status<>'RELEASED' OR l.qc_status<>'PASSED' OR l.hold_reason<>'' OR trim(l.supplier)='' OR trim(l.origin)='' OR EXISTS(SELECT 1 FROM operation_archived_lots WHERE lot_id=l.id) OR json_extract(j.value,'$.release_id')<>(SELECT id FROM release_decisions WHERE lot_id=l.id ORDER BY rowid DESC LIMIT 1) OR NOT EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified=1) OR EXISTS(SELECT 1 FROM documents WHERE lot_id=l.id AND verified<>1))) THEN RAISE(ABORT,'GATE_REVISION_NOT_RELEASED') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.inputs_json) j JOIN lots l ON l.id=json_extract(j.value,'$.lot_id') WHERE json_extract(j.value,'$.grams')>l.available_grams+COALESCE((SELECT grams FROM operation_current_inputs c WHERE c.batch_id=NEW.batch_id AND c.lot_id=l.id),0)) THEN RAISE(ABORT,'STOCK_EXCEEDED') END;
END;
--> statement-breakpoint
CREATE TRIGGER revision_apply AFTER INSERT ON blend_revisions BEGIN
 UPDATE lots SET available_grams=available_grams+COALESCE((SELECT json_extract(j.value,'$.grams') FROM blend_revisions r,json_each(r.inputs_json) j WHERE r.batch_id=NEW.batch_id AND r.revision=NEW.expected_revision AND json_extract(j.value,'$.lot_id')=lots.id),CASE WHEN NEW.expected_revision=0 THEN COALESCE((SELECT grams FROM blend_inputs WHERE batch_id=NEW.batch_id AND lot_id=lots.id),0) ELSE 0 END)-COALESCE((SELECT json_extract(j.value,'$.grams') FROM json_each(NEW.inputs_json) j WHERE json_extract(j.value,'$.lot_id')=lots.id),0),updated_at=NEW.created_at WHERE organization_id=NEW.organization_id AND (id IN (SELECT json_extract(value,'$.lot_id') FROM json_each(NEW.inputs_json)) OR id IN (SELECT lot_id FROM blend_inputs WHERE batch_id=NEW.batch_id) OR id IN (SELECT json_extract(j.value,'$.lot_id') FROM blend_revisions r,json_each(r.inputs_json) j WHERE r.batch_id=NEW.batch_id AND r.revision=NEW.expected_revision));
 UPDATE lots SET release_status='NOT_READY' WHERE organization_id=NEW.organization_id AND available_grams=0 AND release_status='RELEASED';
 INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,previous_value,new_value) VALUES(NEW.id||':audit',NEW.organization_id,'batch',NEW.batch_id,'ADJUST_BLEND',NEW.created_by,json_object('revision',NEW.expected_revision),json_object('revision',NEW.revision,'reason',NEW.reason,'inputs',json(NEW.inputs_json),'total_grams',NEW.total_grams));
END;
--> statement-breakpoint
CREATE TRIGGER stage_guard BEFORE INSERT ON production_stages BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN blend_batches b ON b.organization_id=u.organization_id WHERE u.id=NEW.created_by AND b.id=NEW.batch_id AND b.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR')))) THEN RAISE(ABORT,'ROLE_PRODUCTION') END;
 SELECT CASE WHEN NEW.stage<> CASE (SELECT count(*) FROM production_stages WHERE batch_id=NEW.batch_id) WHEN 0 THEN 'RECEIPT' WHEN 1 THEN 'BLENDING' WHEN 2 THEN 'DRYING' WHEN 3 THEN 'PACKING' ELSE '' END THEN RAISE(ABORT,'STAGE_ORDER') END;
 SELECT CASE WHEN COALESCE((SELECT sum(grams) FROM operation_current_inputs WHERE batch_id=NEW.batch_id),0)<>COALESCE((SELECT total_grams FROM blend_revisions WHERE batch_id=NEW.batch_id ORDER BY revision DESC LIMIT 1),(SELECT total_grams FROM blend_batches WHERE id=NEW.batch_id)) THEN RAISE(ABORT,'BATCH_INCOMPLETE') END;
END;
--> statement-breakpoint
CREATE TRIGGER stage_audit AFTER INSERT ON production_stages BEGIN INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES(NEW.id||':audit',NEW.organization_id,'batch',NEW.batch_id,'PRODUCTION_STAGE',NEW.created_by,json_object('stage',NEW.stage,'note',NEW.note)); END;
--> statement-breakpoint
CREATE TRIGGER finished_guard BEFORE INSERT ON finished_lots BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM users u JOIN blend_batches b ON b.organization_id=u.organization_id WHERE u.id=NEW.created_by AND b.id=NEW.batch_id AND b.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR')))) THEN RAISE(ABORT,'ROLE_FINISHED') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM production_stages WHERE batch_id=NEW.batch_id AND stage='PACKING') THEN RAISE(ABORT,'STAGE_PACKING_REQUIRED') END;
 SELECT CASE WHEN NEW.batch_revision<>COALESCE((SELECT max(revision) FROM blend_revisions WHERE batch_id=NEW.batch_id),0) THEN RAISE(ABORT,'REVISION_CONFLICT') END;
 SELECT CASE WHEN NEW.grams+COALESCE((SELECT sum(grams) FROM finished_lots WHERE batch_id=NEW.batch_id),0)>COALESCE((SELECT total_grams FROM blend_revisions WHERE batch_id=NEW.batch_id ORDER BY revision DESC LIMIT 1),(SELECT total_grams FROM blend_batches WHERE id=NEW.batch_id)) THEN RAISE(ABORT,'MASS_BALANCE_EXCEEDED') END;
END;
--> statement-breakpoint
CREATE TRIGGER finished_audit AFTER INSERT ON finished_lots BEGIN INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES(NEW.id||':audit',NEW.organization_id,'finished',NEW.id,'FINISHED_OUTPUT',NEW.created_by,json_object('batch_id',NEW.batch_id,'revision',NEW.batch_revision,'grams',NEW.grams,'code',NEW.code)); END;
--> statement-breakpoint
CREATE TRIGGER lifecycle_immutable_update BEFORE UPDATE ON lot_lifecycle_events BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER lifecycle_immutable_delete BEFORE DELETE ON lot_lifecycle_events BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER revision_immutable_update BEFORE UPDATE ON blend_revisions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER revision_immutable_delete BEFORE DELETE ON blend_revisions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER stage_immutable_update BEFORE UPDATE ON production_stages BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER stage_immutable_delete BEFORE DELETE ON production_stages BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER finished_immutable_update BEFORE UPDATE ON finished_lots BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER finished_immutable_delete BEFORE DELETE ON finished_lots BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER lot_immutable_delete BEFORE DELETE ON lots BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER batch_immutable_delete BEFORE DELETE ON blend_batches BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER batch_immutable_update BEFORE UPDATE ON blend_batches BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
--> statement-breakpoint
CREATE TRIGGER document_immutable_delete BEFORE DELETE ON documents BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;

--> statement-breakpoint
CREATE TRIGGER intake_decision_guard BEFORE UPDATE OF status ON supplier_intakes BEGIN
 SELECT RAISE(ABORT,'INTAKE_CONFLICT') WHERE OLD.status<>'PENDING' OR NEW.status NOT IN ('ACCEPTED','REJECTED');
 SELECT RAISE(ABORT,'ROLE_INTAKE') WHERE NOT EXISTS(SELECT 1 FROM users u WHERE u.id=NEW.decided_by AND u.organization_id=NEW.organization_id AND u.active=1 AND (u.role IN ('ADMIN','OPERATOR') OR EXISTS(SELECT 1 FROM json_each(u.roles_json) WHERE value IN ('ADMIN','OPERATOR'))));
 SELECT RAISE(ABORT,'INTAKE_LOT') WHERE NEW.status='ACCEPTED' AND NOT EXISTS(SELECT 1 FROM lots l WHERE l.id=NEW.lot_id AND l.organization_id=NEW.organization_id);
END;
