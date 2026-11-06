CREATE TABLE `authorization_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`allowed_roles` text NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TRIGGER authorization_check BEFORE INSERT ON authorization_checks BEGIN
 SELECT RAISE(ABORT,'ROLE_MUTATION_CHANGED') WHERE NOT EXISTS(SELECT 1 FROM users u WHERE u.id=NEW.actor_id AND u.organization_id=NEW.organization_id AND u.active=1 AND ((json_array_length(u.roles_json)=0 AND u.role IN (SELECT value FROM json_each(NEW.allowed_roles))) OR EXISTS(SELECT 1 FROM json_each(u.roles_json) assigned JOIN json_each(NEW.allowed_roles) allowed ON assigned.value=allowed.value)));
END;
--> statement-breakpoint
CREATE TRIGGER authorization_cleanup AFTER INSERT ON authorization_checks BEGIN DELETE FROM authorization_checks WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER intake_supplier_active BEFORE UPDATE OF status ON supplier_intakes WHEN NEW.status='ACCEPTED' BEGIN SELECT RAISE(ABORT,'INTAKE_SUPPLIER_INACTIVE') WHERE NOT EXISTS(SELECT 1 FROM suppliers WHERE id=NEW.supplier_id AND organization_id=NEW.organization_id AND active=1); END;
