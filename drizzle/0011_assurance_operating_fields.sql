ALTER TABLE assurance_lots ADD COLUMN harvested_on TEXT;
ALTER TABLE assurance_lots ADD COLUMN intake_note TEXT;

ALTER TABLE assurance_specs ADD COLUMN delivery_on TEXT;
ALTER TABLE assurance_specs ADD COLUMN note TEXT;

ALTER TABLE assurance_actual_inputs ADD COLUMN match_id TEXT REFERENCES assurance_matches(id);

ALTER TABLE assurance_run_versions ADD COLUMN loss_grams INTEGER CHECK (loss_grams>=0 AND typeof(loss_grams)='integer' OR loss_grams IS NULL);
ALTER TABLE assurance_run_versions ADD COLUMN other_output_grams INTEGER CHECK (other_output_grams>=0 AND typeof(other_output_grams)='integer' OR other_output_grams IS NULL);

CREATE INDEX assurance_lot_checks_lookup ON qc_checks(lot_id,organization_id);
CREATE INDEX assurance_lot_documents_lookup ON documents(lot_id,verified,document_type);

CREATE TRIGGER assurance_actual_match_scope BEFORE INSERT ON assurance_actual_inputs
WHEN NEW.match_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM assurance_matches m JOIN assurance_allocations a ON a.order_id=m.order_id AND a.spec_version=m.spec_version
  WHERE a.id=NEW.run_id AND m.id=NEW.match_id AND m.lot_id=NEW.lot_id AND m.outcome='MATCH'
) BEGIN SELECT RAISE(ABORT,'GATE_MANAGED_ACTUAL_MATCH'); END;
