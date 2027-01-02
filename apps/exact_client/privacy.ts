// The app lock's PIN check. It keeps a curious person at home out of the app. It
// is not encryption: the app's saved answers and name lie in ordinary app
// storage, and anyone who can read that storage reads them without the PIN.
//
// The PIN itself is never stored, only PBKDF2-HMAC-SHA-256 with a random salt.
// That stops someone from reading the PIN (which may also open her phone or her
// bank app) at a glance, no more. Four digits are 10,000 guesses, and a computer
// that has the saved value tries them all within minutes. More rounds would keep a
// cheap phone waiting. The delays between wrong guesses, kept in Contract state,
// slow a person at the screen.

const ROUNDS = 10_000;
const PIN = /^[0-9]{4,8}$/;

/** One 32-byte block of PBKDF2-HMAC-SHA-256 as hex. The password is ASCII and at most 64 characters. */
async function pbkdf2(password: string, salt: string, rounds: number): Promise<string> {
  // HMAC hashes the padded key with the message, then the other padded key with that
  // hash. The platform's digest does this several times faster than script can on a phone.
  const encoder = new TextEncoder();
  const key = encoder.encode(password.padEnd(64, '\0'));
  const inner = new Uint8Array(96);
  const outer = new Uint8Array(96);
  inner.set(key.map((byte) => byte ^ 0x36));
  outer.set(key.map((byte) => byte ^ 0x5c));
  let message = new Uint8Array([
    ...inner.subarray(0, 64),
    ...encoder.encode(`${salt}\0\0\0\u0001`),
  ]);
  const sum = new Int32Array(8);
  for (let round = 0; round < rounds; round++) {
    outer.set(new Uint8Array(await crypto.subtle.digest('SHA-256', message)), 64);
    const hash = await crypto.subtle.digest('SHA-256', outer);
    inner.set(new Uint8Array(hash), 64);
    message = inner;
    const words = new Int32Array(hash);
    for (let i = 0; i < 8; i++) sum[+i] = (sum[+i] ?? 0) ^ (words[+i] ?? 0);
  }
  return Array.from(new Uint8Array(sum.buffer), (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
}

/** What to save for a new PIN, `v1$rounds$salt$hash`. The PIN itself is never saved. */
export async function makePin(pin: string): Promise<string> {
  if (!PIN.test(pin)) throw new Error('A PIN has 4 to 8 digits');
  const salt = crypto.randomUUID() + crypto.randomUUID();
  return `v1$${ROUNDS}$${salt}$${await pbkdf2(pin, salt, ROUNDS)}`;
}

/** Whether the PIN matches. A saved value that this version cannot read matches nothing. */
export async function checkPin(pin: string, saved: string): Promise<boolean> {
  const [, rounds, salt, hash] = /^v1\$([1-9]\d*)\$([^$]+)\$([0-9a-f]{64})$/.exec(saved) ?? [];
  return PIN.test(pin) && salt !== undefined && (await pbkdf2(pin, salt, Number(rounds))) === hash;
}
