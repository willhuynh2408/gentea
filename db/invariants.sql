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
