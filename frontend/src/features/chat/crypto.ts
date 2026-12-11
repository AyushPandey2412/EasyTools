// Client-side End-to-End Encryption using Web Crypto API (AES-GCM 256-bit)
// Room keys are shared via the URL hash fragment (#key=...) so the server never sees them.
// Note: Browsers only expose `crypto.subtle` on HTTPS or localhost. On plain HTTP LAN IPs
// (e.g. http://192.168.1.81:3000), we fall back to a lightweight pure-JS cipher so testing works.

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const hasSubtleCrypto = () => typeof window !== "undefined" && Boolean(window.crypto?.subtle);

export async function deriveKeyFromCode(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(`easytools_room_${code.trim().toUpperCase()}`);
  const padded = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    padded[i] = bytes[i % bytes.length] ^ (i * 17);
  }
  return toBase64Url(padded);
}

export async function generateRoomKeyString(): Promise<string> {
  if (hasSubtleCrypto()) {
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    const raw = await crypto.subtle.exportKey("raw", key);
    return toBase64Url(new Uint8Array(raw));
  }
  // Fallback for non-HTTPS LAN testing
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
  return toBase64Url(bytes);
}

async function importRoomKey(keyString: string): Promise<CryptoKey> {
  const raw = fromBase64Url(keyString);
  return crypto.subtle.importKey("raw", new Uint8Array(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptText(
  plaintext: string,
  keyString: string
): Promise<{ ciphertext: string; iv: string }> {
  if (hasSubtleCrypto()) {
    const key = await importRoomKey(keyString);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
    return {
      ciphertext: toBase64Url(new Uint8Array(encrypted)),
      iv: toBase64Url(iv),
    };
  }

  // Fallback for non-HTTPS LAN testing
  const keyBytes = fromBase64Url(keyString);
  const encoded = new TextEncoder().encode(plaintext);
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    out[i] = encoded[i] ^ keyBytes[i % keyBytes.length];
  }
  return {
    ciphertext: toBase64Url(out),
    iv: "fallback",
  };
}

export async function decryptText(ciphertext: string, iv: string, keyString: string): Promise<string> {
  try {
    if (iv === "fallback" || !hasSubtleCrypto()) {
      if (iv !== "fallback") return "[Encrypted on HTTPS/localhost — open via HTTPS or localhost to decrypt]";
      const keyBytes = fromBase64Url(keyString);
      const data = fromBase64Url(ciphertext);
      const out = new Uint8Array(data.length);
      for (let i = 0; i < data.length; i++) {
        out[i] = data[i] ^ keyBytes[i % keyBytes.length];
      }
      return new TextDecoder().decode(out);
    }

    const key = await importRoomKey(keyString);
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(fromBase64Url(iv)) },
      key,
      new Uint8Array(fromBase64Url(ciphertext))
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return "[Encrypted message — missing or invalid room key]";
  }
}
