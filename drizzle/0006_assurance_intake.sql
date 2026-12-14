CREATE TABLE assurance_lots (
  lot_id TEXT PRIMARY KEY NOT NULL REFERENCES lots(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  managed_by TEXT NOT NULL REFERENCES users(id),
  prior_qc_id TEXT REFERENCES qc_checks(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE assurance_grants (
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  permission TEXT NOT NULL CHECK (permission IN ('BRAND','ALLOCATION_APPROVER')),
  PRIMARY KEY (organization_id,user_id,permission)
);

CREATE TABLE assurance_evidence_requests (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  kind TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  document_id TEXT REFERENCES documents(id),
  resolved_by TEXT REFERENCES users(id),
  resolved_at TEXT
);
CREATE INDEX assurance_evidence_lot ON assurance_evidence_requests(organization_id,lot_id,resolved_at);

CREATE TABLE assurance_hold_checks (
  decision_id TEXT PRIMARY KEY NOT NULL REFERENCES release_decisions(id),
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  qc_id TEXT REFERENCES qc_checks(id)
);

CREATE VIEW assurance_qc_staff AS
SELECT id,organization_id FROM users u WHERE active=1 AND
  CASE WHEN json_valid(u.roles_json) AND json_array_length(u.roles_json)>0
       THEN EXISTS (SELECT 1 FROM json_each(u.roles_json) WHERE value='QC')
       ELSE u.role='QC' END;

CREATE TRIGGER assurance_qc_guard BEFORE INSERT ON qc_checks
WHEN EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.lot_id) BEGIN
  SELECT RAISE(ABORT,'ROLE_MANAGED_QC') WHERE NOT EXISTS (
    SELECT 1 FROM assurance_qc_staff WHERE id=NEW.checked_by AND organization_id=NEW.organization_id
  );
  SELECT RAISE(ABORT,'GATE_MANAGED_POLICY') WHERE NOT EXISTS (
    SELECT 1 FROM organization_settings WHERE organization_id=NEW.organization_id
  );
END;

CREATE TRIGGER assurance_release_guard BEFORE INSERT ON release_decisions
WHEN EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.lot_id) BEGIN
  SELECT RAISE(ABORT,'ROLE_MANAGED_QC') WHERE NOT EXISTS (
    SELECT 1 FROM assurance_qc_staff WHERE id=NEW.decided_by AND organization_id=NEW.organization_id
  );
  SELECT RAISE(ABORT,'GATE_MANAGED_POLICY') WHERE NEW.decision='RELEASED' AND (
    NOT EXISTS (SELECT 1 FROM organization_settings WHERE organization_id=NEW.organization_id) OR
    EXISTS (SELECT 1 FROM assurance_evidence_requests WHERE lot_id=NEW.lot_id AND resolved_at IS NULL) OR
    (SELECT prior_qc_id FROM assurance_lots WHERE lot_id=NEW.lot_id) =
    (SELECT id FROM qc_checks WHERE lot_id=NEW.lot_id ORDER BY rowid DESC LIMIT 1)
  );
  SELECT RAISE(ABORT,'GATE_MANAGED_POLICY') WHERE NEW.decision='RELEASED' AND (
    SELECT h.qc_id FROM assurance_hold_checks h JOIN release_decisions d ON d.id=h.decision_id
    WHERE h.lot_id=NEW.lot_id ORDER BY d.rowid DESC LIMIT 1
  ) = (SELECT id FROM qc_checks WHERE lot_id=NEW.lot_id ORDER BY rowid DESC LIMIT 1);
END;

CREATE TRIGGER assurance_hold_record AFTER INSERT ON release_decisions
WHEN NEW.decision='BLOCKED' AND EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.lot_id) BEGIN
  INSERT INTO assurance_hold_checks(decision_id,lot_id,qc_id) VALUES (
    NEW.id,NEW.lot_id,(SELECT id FROM qc_checks WHERE lot_id=NEW.lot_id ORDER BY rowid DESC LIMIT 1)
  );
END;

CREATE TRIGGER assurance_verify_guard BEFORE UPDATE OF verified ON documents
WHEN NEW.verified=1 AND EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.lot_id) BEGIN
  SELECT RAISE(ABORT,'ROLE_MANAGED_QC') WHERE NOT EXISTS (
    SELECT 1 FROM assurance_qc_staff WHERE id=NEW.verified_by AND organization_id=NEW.organization_id
  );
END;

CREATE TRIGGER assurance_legacy_blend_guard BEFORE INSERT ON blend_inputs
WHEN EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.lot_id) BEGIN
  SELECT RAISE(ABORT,'GATE_MANAGED_LOT');
END;

CREATE TRIGGER assurance_legacy_revision_guard BEFORE INSERT ON blend_revisions
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.inputs_json) j JOIN assurance_lots m ON m.lot_id=json_extract(j.value,'$.lot_id')
  WHERE json_extract(j.value,'$.grams')>COALESCE((SELECT c.grams FROM operation_current_inputs c WHERE c.batch_id=NEW.batch_id AND c.lot_id=m.lot_id),0)
) BEGIN
  SELECT RAISE(ABORT,'GATE_MANAGED_LOT');
END;

CREATE TRIGGER assurance_legacy_share_guard BEFORE INSERT ON trace_shares
WHEN NEW.entity_type='lot' AND EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.entity_id) BEGIN
  SELECT RAISE(ABORT,'GATE_MANAGED_LOT');
END;
