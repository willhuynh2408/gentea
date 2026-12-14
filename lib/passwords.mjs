const iterations = 100000;

/** @param {Uint8Array} data */
function hex(data) {
  return Array.from(data, byte => byte.toString(16).padStart(2, '0')).join('');
}

/** @param {string} password @param {Uint8Array<ArrayBuffer>} salt */
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return hex(new Uint8Array(bits));
}

/** @param {string} password */
export async function encodePassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iterations}$${hex(salt)}$${await derive(password, salt)}`;
}

/** @param {string} password @param {string} encoded */
export async function verifyPassword(password, encoded) {
  const parts = /^pbkdf2\$100000\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(encoded);
  if (!parts) return false;
  const [, saltHex, expected] = parts;
  const salt = new Uint8Array(16);
  for (let index = 0; index < salt.length; index++) salt[index] = parseInt(saltHex.slice(index * 2, index * 2 + 2), 16);
  const actual = await derive(password, salt);
  let difference = 0;
  for (let index = 0; index < actual.length; index++) difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}
