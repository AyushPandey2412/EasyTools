// Client-side AES-GCM encryption. HTTPS or localhost is required.
// Keys derived from room identifiers or join codes are known to the server,
// so this is not end-to-end encryption.

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function subtle(): SubtleCrypto {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("Encrypted chat requires HTTPS or localhost");
  }
  return window.crypto.subtle;
}

// Preserve the existing derivation so previously encrypted messages remain readable.
export async function deriveKeyFromCode(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(`easytools_room_${code.trim().toUpperCase()}`);
  const padded = new Uint8Array(32);
  for (let i = 0; i < 32; i++) padded[i] = bytes[i % bytes.length] ^ (i * 17);
  return toBase64Url(padded);
}

export async function generateRoomKeyString(): Promise<string> {
  const key = await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  return toBase64Url(new Uint8Array(await subtle().exportKey("raw", key)));
}

async function importRoomKey(value: string): Promise<CryptoKey> {
  return subtle().importKey("raw", new Uint8Array(fromBase64Url(value)), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptText(plaintext: string, keyString: string): Promise<{ ciphertext: string; iv: string }> {
  const key = await importRoomKey(keyString);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await subtle().encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext));
  return { ciphertext: toBase64Url(new Uint8Array(encrypted)), iv: toBase64Url(iv) };
}

export async function decryptText(ciphertext: string, iv: string, keyString: string): Promise<string> {
  if (iv === "fallback") {
    const key = fromBase64Url(keyString);
    const data = fromBase64Url(ciphertext);
    return new TextDecoder().decode(data.map((byte, index) => byte ^ key[index % key.length]));
  }
  try {
    const key = await importRoomKey(keyString);
    const decrypted = await subtle().decrypt(
      { name: "AES-GCM", iv: new Uint8Array(fromBase64Url(iv)) }, key,
      new Uint8Array(fromBase64Url(ciphertext))
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return "[Encrypted message: missing key or secure connection]";
  }
}
