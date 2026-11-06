import { sqliteTable, text, integer, real, uniqueIndex, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
const id = () => text('id').primaryKey();
const org = () => text('organization_id').notNull().references(() => organizations.id);
const time = () => text().notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);
export const organizations = sqliteTable('organizations', { id: id(), name: text().notNull(), is_demo:integer().notNull().default(1), created_at: time() });
export const users = sqliteTable('users', { id:id(), organization_id:org(), name:text().notNull(), role:text().notNull(),roles_json:text().notNull().default('[]'),active:integer().notNull().default(1), email:text(),password_hash:text(),created_at:time() }, t=>[check('valid_role',sql`${t.role} IN ('ADMIN','QC','OPERATOR')`),uniqueIndex('unique_user_email').on(t.email)]);
export const loginAttempts=sqliteTable('login_attempts',{id:id(),attempts:integer().notNull().default(0)});
export const sessions = sqliteTable('sessions', { id:id(), user_id:text().notNull().references(()=>users.id), expires_at:text().notNull(), created_at:time() });
export const lots = sqliteTable('lots', {
  id:id(),organization_id:org(),code:text().notNull(),tea_type:text().notNull(),supplier:text().notNull(),origin:text().notNull(),received_at:text().notNull(),
  initial_grams:integer().notNull(),available_grams:integer().notNull(),qc_status:text().notNull().default('NOT_STARTED'),release_status:text().notNull().default('NOT_READY'),hold_reason:text().notNull().default(''),created_by:text().notNull().references(()=>users.id),created_at:time(),updated_at:time(),
},t=>[uniqueIndex('lot_code_org').on(t.organization_id,t.code),check('stock_nonnegative',sql`${t.available_grams} >= 0 AND ${t.available_grams} <= ${t.initial_grams} AND ${t.initial_grams}>0`)]);
export const documents = sqliteTable('documents', {id:id(),lot_id:text().notNull().references(()=>lots.id),organization_id:org(),name:text().notNull(),document_type:text().notNull().default('SOURCE'),mime:text().notNull(),size:integer().notNull(),storage_key:text().notNull(),verified:integer().notNull().default(0),uploaded_by:text().notNull().references(()=>users.id),verified_by:text().references(()=>users.id),created_at:time()});
export const qcChecks=sqliteTable('qc_checks',{id:id(),lot_id:text().notNull().references(()=>lots.id),organization_id:org(),moisture:real().notNull(),sensory:integer().notNull(),contaminants:integer().notNull(),result:text().notNull(),note:text().notNull(),policy_version:integer().notNull().default(1),extra_results:text().notNull().default('{}'),checked_by:text().notNull().references(()=>users.id),created_at:time()});
export const releaseDecisions=sqliteTable('release_decisions',{id:id(),lot_id:text().notNull().references(()=>lots.id),organization_id:org(),decision:text().notNull(),reason:text().notNull(),decided_by:text().notNull().references(()=>users.id),created_at:time()});
export const blendBatches=sqliteTable('blend_batches',{id:id(),organization_id:org(),code:text().notNull(),name:text().notNull(),produced_on:text().notNull(),note:text().notNull().default(''),total_grams:integer().notNull(),created_by:text().notNull().references(()=>users.id),created_at:time()},t=>[uniqueIndex('blend_code_org').on(t.organization_id,t.code),check('batch_positive',sql`${t.total_grams}>0`)]);
export const blendInputs=sqliteTable('blend_inputs',{id:id(),batch_id:text().notNull().references(()=>blendBatches.id),lot_id:text().notNull().references(()=>lots.id),organization_id:org(),grams:integer().notNull(),release_id:text().notNull().references(()=>releaseDecisions.id),created_at:time()},t=>[uniqueIndex('one_lot_per_batch').on(t.batch_id,t.lot_id),check('positive_input',sql`${t.grams}>0 AND typeof(${t.grams})='integer'`)]);
export const auditLogs=sqliteTable('audit_logs',{id:id(),organization_id:org(),entity_type:text().notNull(),entity_id:text().notNull(),action:text().notNull(),actor_id:text().notNull().references(()=>users.id),previous_value:text(),new_value:text(),created_at:time()});
export * from './management-schema';
export * from './operations-schema';
export const qcStartEvents=sqliteTable('qc_start_events',{id:id(),organization_id:org(),lot_id:text().notNull().references(()=>lots.id),actor_id:text().notNull().references(()=>users.id),created_at:time()});
