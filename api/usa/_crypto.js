// Afkóðun á _usa/data.enc.json (AES-256-CBC + HMAC-SHA256), sama snið og byggja-gogn.ps1 skrifar.
const enc = new TextEncoder();

function fromB64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function decryptBundle(blob, secret) {
  const encKeyRaw = await crypto.subtle.digest('SHA-256', enc.encode('enc|' + secret));
  const macKeyRaw = await crypto.subtle.digest('SHA-256', enc.encode('mac|' + secret));
  const iv = fromB64(blob.iv);
  const ct = fromB64(blob.ct);
  const mac = fromB64(blob.mac);
  const macKey = await crypto.subtle.importKey('raw', macKeyRaw, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const signed = new Uint8Array(iv.length + ct.length);
  signed.set(iv, 0);
  signed.set(ct, iv.length);
  const ok = await crypto.subtle.verify('HMAC', macKey, mac, signed);
  if (!ok) throw new Error('Gögn stemma ekki við USA_SECRET');
  const aesKey = await crypto.subtle.importKey('raw', encKeyRaw, { name: 'AES-CBC' }, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, aesKey, ct);
  return new TextDecoder().decode(plain);
}
