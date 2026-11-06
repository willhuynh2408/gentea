DROP TRIGGER input_consume;
--> statement-breakpoint
CREATE TRIGGER input_consume AFTER INSERT ON blend_inputs BEGIN
 UPDATE lots SET available_grams=available_grams-NEW.grams,release_status=iif(available_grams-NEW.grams=0,'NOT_READY',release_status),updated_at=NEW.created_at WHERE id=NEW.lot_id;
END;
