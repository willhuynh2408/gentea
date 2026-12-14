CREATE TABLE assurance_passport_assets (
  id TEXT PRIMARY KEY NOT NULL,
  passport_id TEXT NOT NULL REFERENCES assurance_passports(id),
  storage_key TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 3200),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 3200),
  alt TEXT NOT NULL,
  caption TEXT NOT NULL,
  credit TEXT NOT NULL,
  consent_ref TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id,passport_id)
);
CREATE INDEX assurance_assets_passport ON assurance_passport_assets(passport_id);

ALTER TABLE assurance_passport_versions ADD COLUMN asset_id TEXT REFERENCES assurance_passport_assets(id);

CREATE TRIGGER assurance_asset_scope BEFORE INSERT ON assurance_passport_versions
WHEN NEW.asset_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM assurance_passport_assets WHERE id=NEW.asset_id AND passport_id=NEW.passport_id
) BEGIN SELECT RAISE(ABORT,'GATE_MANAGED_ASSET'); END;

CREATE TRIGGER assurance_asset_keep_update BEFORE UPDATE ON assurance_passport_assets BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_asset_keep_delete BEFORE DELETE ON assurance_passport_assets BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_version_asset_keep BEFORE UPDATE OF asset_id ON assurance_passport_versions
WHEN OLD.asset_id IS NOT NEW.asset_id BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
