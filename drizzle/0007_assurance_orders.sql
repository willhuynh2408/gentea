CREATE TABLE assurance_orders (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  code TEXT NOT NULL,
  brand TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (organization_id,code)
);

CREATE TABLE assurance_specs (
  order_id TEXT NOT NULL REFERENCES assurance_orders(id),
  version INTEGER NOT NULL CHECK (version>0),
  required_grams INTEGER NOT NULL CHECK (required_grams>0 AND typeof(required_grams)='integer'),
  criteria TEXT NOT NULL CHECK (json_valid(criteria) AND json_type(criteria)='array'),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (order_id,version)
);

CREATE TABLE assurance_matches (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL,
  spec_version INTEGER NOT NULL,
  lot_id TEXT NOT NULL REFERENCES lots(id),
  basis TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('MATCH','MISMATCH','UNKNOWN')),
  results TEXT NOT NULL CHECK (json_valid(results) AND json_type(results)='array'),
  evaluated_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY (order_id,spec_version) REFERENCES assurance_specs(order_id,version)
);
CREATE INDEX assurance_match_lookup ON assurance_matches(order_id,lot_id,spec_version);

CREATE TABLE assurance_allocations (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  order_id TEXT NOT NULL,
  spec_version INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PROPOSED','APPROVED','ISSUED','CANCELLED')),
  request_key TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  acted_by TEXT REFERENCES users(id),
  acted_at TEXT,
  reason TEXT,
  FOREIGN KEY (order_id,spec_version) REFERENCES assurance_specs(order_id,version),
  UNIQUE (organization_id,created_by,request_key)
);
CREATE UNIQUE INDEX assurance_one_open_allocation ON assurance_allocations(order_id) WHERE status<>'CANCELLED';

CREATE TABLE assurance_allocation_lines (
  allocation_id TEXT NOT NULL REFERENCES assurance_allocations(id),
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  grams INTEGER NOT NULL CHECK (grams>0 AND typeof(grams)='integer'),
  match_id TEXT NOT NULL REFERENCES assurance_matches(id),
  PRIMARY KEY (allocation_id,lot_id)
);
CREATE INDEX assurance_allocated_lot ON assurance_allocation_lines(lot_id);

CREATE VIEW assurance_reserved_stock AS
SELECT l.lot_id,sum(l.grams) reserved_grams FROM assurance_allocation_lines l
JOIN assurance_allocations a ON a.id=l.allocation_id WHERE a.status='APPROVED' GROUP BY l.lot_id;

CREATE TABLE assurance_inventory (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  lot_id TEXT NOT NULL REFERENCES assurance_lots(lot_id),
  allocation_id TEXT NOT NULL REFERENCES assurance_allocations(id),
  kind TEXT NOT NULL CHECK (kind IN ('RESERVE','UNRESERVE','ISSUE','EXTRA_ISSUE','RETURN')),
  grams INTEGER NOT NULL CHECK (grams>0 AND typeof(grams)='integer'),
  actor_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX assurance_inventory_lot ON assurance_inventory(organization_id,lot_id);

CREATE TRIGGER assurance_stock_guard BEFORE UPDATE OF available_grams ON lots
WHEN EXISTS (SELECT 1 FROM assurance_lots WHERE lot_id=NEW.id) BEGIN
  SELECT RAISE(ABORT,'STOCK_MANAGED_LOT') WHERE NEW.available_grams<COALESCE(
    (SELECT reserved_grams FROM assurance_reserved_stock WHERE lot_id=NEW.id),0
  );
END;

CREATE TRIGGER assurance_specs_keep_update BEFORE UPDATE ON assurance_specs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_specs_keep_delete BEFORE DELETE ON assurance_specs BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_matches_keep_update BEFORE UPDATE ON assurance_matches BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_matches_keep_delete BEFORE DELETE ON assurance_matches BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_inventory_keep_update BEFORE UPDATE ON assurance_inventory BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
CREATE TRIGGER assurance_inventory_keep_delete BEFORE DELETE ON assurance_inventory BEGIN SELECT RAISE(ABORT,'HISTORY_IMMUTABLE'); END;
