// Text encryption shared with the browser (public/crypto.js).
// Format: SLIMEENC1.<iterations>.<salt b64>.<iv b64>.<ciphertext+tag b64>
// Plain text is gzipped first (smaller), then AES-256-GCM with a key from PBKDF2-SHA256(password).
import { randomBytes, pbkdf2Sync, createCipheriv, createDecipheriv } from 'node:crypto';
import zlib from 'node:zlib';

const TAG = 'SLIMEENC1';
const ITERATIONS = 250000;

export function encryptText(text, password) {
  if (!password) throw new Error('DASHBOARD_PASSWORD is empty');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const packed = zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
  const body = Buffer.concat([cipher.update(packed), cipher.final(), cipher.getAuthTag()]);
  return [TAG, ITERATIONS, salt.toString('base64'), iv.toString('base64'), body.toString('base64')].join('.') + '\n';
}

export function decryptText(blob, password) {
  const [tag, iter, salt, iv, body] = blob.trim().split('.');
  if (tag !== TAG) throw new Error('not an encrypted dashboard file');
  const key = pbkdf2Sync(password, Buffer.from(salt, 'base64'), Number(iter), 32, 'sha256');
  const raw = Buffer.from(body, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  const packed = Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]);
  return zlib.gunzipSync(packed).toString('utf8');
}
