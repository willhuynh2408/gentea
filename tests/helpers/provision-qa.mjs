import { createClient } from '@libsql/client';
import { provisionOrganization } from '../../scripts/provision-organization.mjs';

export async function provisionQA(input) {
  const url = process.env.TEST_DATABASE_URL;
  const authToken = process.env.TEST_DATABASE_AUTH_TOKEN;
  const target = URL.canParse(url ?? '') ? new URL(url) : null;
  if (!target || !['file:', 'libsql:', 'https:'].includes(target.protocol) ||
      target.username || target.password || target.search || target.hash ||
      target.protocol !== 'file:' && !authToken) {
    throw new Error('Set TEST_DATABASE_URL and, for hosted storage, TEST_DATABASE_AUTH_TOKEN for an isolated, migrated QA database.');
  }
  const client = createClient({ url, authToken });
  try {
    return await provisionOrganization(client, input, 'qa-integration');
  } finally {
    client.close();
  }
}
