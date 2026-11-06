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
