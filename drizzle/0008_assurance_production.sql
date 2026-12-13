CREATE TABLE assurance_runs (
  id TEXT PRIMARY KEY NOT NULL REFERENCES assurance_allocations(id),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  finished_code TEXT NOT NULL,
  current_version INTEGER,
  UNIQUE (organization_id,finished_code)
);

CREATE TABLE assurance_run_versions (
  run_id TEXT NOT NULL REFERENCES assurance_runs(id),
  version INTEGER NOT NULL CHECK (version>0),
  status TEXT NOT NULL CHECK (status IN ('PENDING','CONFIRMED','REJECTED')),
  product_name TEXT NOT NULL,
  produced_on TEXT NOT NULL,
  finished_grams INTEGER NOT NULL CHECK (finished_grams>0 AND typeof(finished_grams)='integer'),
  reason TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  PRIMARY KEY (run_id,version)
);
CREATE UNIQUE INDEX assurance_one_pending_run ON assurance_run_versions(run_id) WHERE status='PENDING';

CREATE TABLE assurance_actual_inputs (
  run_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  grams INTEGER NOT NULL CHECK (grams>0 AND typeof(grams)='integer'),
  origin TEXT NOT NULL,
  received_on TEXT NOT NULL,
  qc_id TEXT REFERENCES qc_checks(id),
  release_id TEXT REFERENCES release_decisions(id),
  PRIMARY KEY (run_id,version,lot_id),
  FOREIGN KEY (run_id,version) REFERENCES assurance_run_versions(run_id,version)
);
CREATE INDEX assurance_actual_lot ON assurance_actual_inputs(lot_id);

CREATE TABLE assurance_impacts (
  run_id TEXT NOT NULL REFERENCES assurance_runs(id),
  version INTEGER NOT NULL,
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  decision_id TEXT NOT NULL REFERENCES release_decisions(id),
  created_at TEXT NOT NULL,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  review_reason TEXT,
  PRIMARY KEY (run_id,decision_id),
  FOREIGN KEY (run_id,version) REFERENCES assurance_run_versions(run_id,version)
);

CREATE TRIGGER assurance_hold_impact AFTER INSERT ON release_decisions
WHEN NEW.decision='BLOCKED' BEGIN
  INSERT INTO assurance_impacts(run_id,version,lot_id,decision_id,created_at)
  SELECT r.id,r.current_version,NEW.lot_id,NEW.id,NEW.created_at FROM assurance_runs r
  JOIN assurance_actual_inputs a ON a.run_id=r.id AND a.version=r.current_version
  WHERE r.organization_id=NEW.organization_id AND a.lot_id=NEW.lot_id;
END;

CREATE TRIGGER assurance_actual_keep_update BEFORE UPDATE ON assurance_actual_inputs
WHEN (SELECT status FROM assurance_run_versions WHERE run_id=OLD.run_id AND version=OLD.version)<>'PENDING'
BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_actual_keep_delete BEFORE DELETE ON assurance_actual_inputs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_run_version_keep_update BEFORE UPDATE ON assurance_run_versions
WHEN OLD.status<>'PENDING' BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_run_version_keep_delete BEFORE DELETE ON assurance_run_versions BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
