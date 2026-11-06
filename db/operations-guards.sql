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
 UPDATE lots SET release_status=CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END,updated_at=NEW.created_at WHERE id=NEW.lot_id;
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
 SELECT CASE WHEN NEW.stage<>CASE (SELECT count(*) FROM production_stages WHERE batch_id=NEW.batch_id) WHEN 0 THEN 'RECEIPT' WHEN 1 THEN 'BLENDING' WHEN 2 THEN 'DRYING' WHEN 3 THEN 'PACKING' ELSE '' END THEN RAISE(ABORT,'STAGE_ORDER') END;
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
