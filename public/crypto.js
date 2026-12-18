// Browser side of src/crypto.mjs: decrypts SLIMEENC1 text with the dashboard password.
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function decryptText(blob, password) {
  const [tag, iter, salt, iv, body] = blob.trim().split('.');
  if (tag !== 'SLIMEENC1') throw new Error('ไฟล์ข้อมูลไม่ถูกต้อง');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64(salt), iterations: Number(iter), hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );
  let packed;
  try {
    packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(iv) }, key, b64(body));
  } catch {
    throw new Error('รหัสผ่านไม่ถูกต้อง');
  }
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
