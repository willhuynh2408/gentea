CREATE TABLE assurance_passports (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  run_id TEXT NOT NULL UNIQUE REFERENCES assurance_runs(id),
  public_id TEXT NOT NULL UNIQUE,
  published_version INTEGER,
  published_at TEXT,
  revoked_at TEXT
);

CREATE TABLE assurance_passport_versions (
  passport_id TEXT NOT NULL REFERENCES assurance_passports(id),
  version INTEGER NOT NULL CHECK (version>0),
  run_version INTEGER NOT NULL CHECK (run_version>0),
  status TEXT NOT NULL CHECK (status IN ('DRAFT','IN_REVIEW','APPROVED')),
  projection TEXT NOT NULL CHECK (json_valid(projection) AND json_type(projection)='object'),
  consent_ref TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  PRIMARY KEY (passport_id,version)
);

CREATE TRIGGER assurance_passport_version_keep_update BEFORE UPDATE ON assurance_passport_versions
WHEN OLD.status='APPROVED' OR OLD.projection<>NEW.projection OR OLD.run_version<>NEW.run_version
BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_passport_version_keep_delete BEFORE DELETE ON assurance_passport_versions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;

CREATE TRIGGER assurance_passport_hold AFTER INSERT ON assurance_impacts BEGIN
  INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,previous_value,new_value,created_at)
  SELECT p.id||':'||NEW.decision_id,p.organization_id,'passport',p.id,'PASSPORT_REVOKED_HOLD',d.decided_by,
    json_object('published_version',p.published_version),json_object('decision_id',NEW.decision_id),NEW.created_at
  FROM assurance_passports p JOIN release_decisions d ON d.id=NEW.decision_id
  WHERE p.run_id=NEW.run_id AND p.published_version IS NOT NULL;
  UPDATE assurance_passports SET published_version=NULL,revoked_at=NEW.created_at WHERE run_id=NEW.run_id AND published_version IS NOT NULL;
END;

CREATE TRIGGER assurance_passport_correction AFTER UPDATE OF current_version ON assurance_runs
WHEN OLD.current_version IS NOT NULL AND NEW.current_version<>OLD.current_version BEGIN
  INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,previous_value,new_value,created_at)
  SELECT p.id||':revision:'||NEW.current_version,p.organization_id,'passport',p.id,'PASSPORT_REVOKED_CORRECTION',v.decided_by,
    json_object('published_version',p.published_version),json_object('run_version',NEW.current_version),v.decided_at
  FROM assurance_passports p JOIN assurance_run_versions v ON v.run_id=NEW.id AND v.version=NEW.current_version
  WHERE p.run_id=NEW.id AND p.published_version IS NOT NULL;
  UPDATE assurance_passports SET published_version=NULL,revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE run_id=NEW.id AND published_version IS NOT NULL;
END;
