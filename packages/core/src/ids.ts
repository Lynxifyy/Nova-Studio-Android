let counter = 0;

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';

function randomBlock(len: number): string {
  const bytes = new Uint8Array(len);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/** Short, collision-resistant id with a readable prefix. */
export function newId(prefix = 'n'): string {
  counter = (counter + 1) % 46656;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36).padStart(3, '0')}${randomBlock(5)}`;
}

export function newSiteId(): string {
  return randomBlock(10);
}

export function newIdFromSeed(prefix: string, seed: number): string {
  return `${prefix}_${Math.abs(seed).toString(36)}`;
}
