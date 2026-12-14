import { createClient } from '@libsql/client/http';
import { userInfo } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { encodePassword } from '../lib/passwords.mjs';

function required(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${label} must contain 1–${maxLength} characters.`);
  }
  return value.trim();
}

export async function provisionOrganization(client, input, operator) {
  const name = required(input.name, 'Owner name', 100);
  const organization = required(input.organization, 'Organization name', 150);
  const email = required(input.email, 'Email', 254).toLowerCase();
  const { password } = input;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new Error('Password must contain 12–128 characters.');
  }

  const organizationId = crypto.randomUUID();
  const ownerId = crypto.randomUUID();
  const encoded = await encodePassword(password);
  try {
    await client.batch([
      { sql: 'INSERT INTO organizations(id,name,is_demo) VALUES (?,?,0)', args: [organizationId, organization] },
      {
        sql: "INSERT INTO users(id,organization_id,name,role,roles_json,email,password_hash) VALUES (?,?,?,'ADMIN','[\"ADMIN\"]',?,?)",
        args: [ownerId, organizationId, name, email, encoded],
      },
      {
        sql: "INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES (?,?, 'organization',?,'ORGANIZATION_PROVISIONED',?,?)",
        args: [crypto.randomUUID(), organizationId, organizationId, ownerId, JSON.stringify({ name: organization, provisioned_by: operator })],
      },
    ], 'write');
  } catch (error) {
    if (/unique_user_email|users\.email/.test(String(error))) throw new Error('The owner email is already in use.');
    throw new Error('Could not provision the organization. Verify database access and schema, then look up the owner before retrying.');
  }
  return { organizationId, ownerId };
}

async function readPassword() {
  if (process.stdin.isTTY) throw new Error('Pipe the initial password from a password manager to standard input.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 512) throw new Error('Password input is too long.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main() {
  let values;
  try {
    ({ values } = parseArgs({ options: { organization: { type: 'string' }, name: { type: 'string' }, email: { type: 'string' } } }));
  } catch {
    throw new Error('Use --organization, --name and --email. Supply the password through standard input.');
  }
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  const target = URL.canParse(url ?? '') ? new URL(url) : null;
  if (!target || !['libsql:', 'https:'].includes(target.protocol) || !target.hostname ||
      target.username || target.password || target.search || target.hash || !authToken || /[\r\n]/.test(authToken)) {
    throw new Error('Set the approved Turso database URL and auth token in the operator environment.');
  }
  const operator = userInfo().username;
  let client;
  try {
    client = createClient({ url, authToken });
  } catch {
    throw new Error('Could not open the approved Turso database.');
  }
  try {
    const provisioned = await provisionOrganization(client, { ...values, password: await readPassword() }, operator);
    console.log(JSON.stringify(provisioned));
  } finally {
    client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
