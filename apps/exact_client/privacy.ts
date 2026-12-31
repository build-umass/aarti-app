// The app lock's PIN check. It keeps a curious person at home out of the app. It
// is not encryption: the app's saved answers and name lie in ordinary app
// storage, and anyone who can read that storage reads them without the PIN.
//
// The PIN itself is never stored, only PBKDF2-HMAC-SHA-256 with a random salt.
// That stops someone from reading the PIN (which may also open her phone or her
// bank app) at a glance, no more. Four digits are 10,000 guesses, and a computer
// that has the saved value tries them all within minutes. More rounds would keep a
// cheap phone waiting, as this runs in the app's own script engine. The delays
// between wrong guesses, kept in Contract state, slow a person at the screen.

const ROUNDS = 10000
const PIN = /^[0-9]{4,8}$/

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]
const START = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]

/** SHA-256's step: the state after one block of 16 words. */
function step(state: number[], block: number[]): number[] {
  const w = block.slice(0, 16)
  let [a, b, c, d, e, f, g, h] = state
  for (let i = 0; i < 64; i++) {
    if (i >= 16) {
      const x = w[i - 15]
      const y = w[i - 2]
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)
      w.push((w[i - 16] + s0 + w[i - 7] + s1) | 0)
    }
    const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))
    const t1 = (h + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
    const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))
    const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0
    h = g
    g = f
    f = e
    e = (d + t1) | 0
    d = c
    c = b
    b = a
    a = (t1 + t2) | 0
  }
  return [state[0] + a, state[1] + b, state[2] + c, state[3] + d, state[4] + e, state[5] + f, state[6] + g, state[7] + h].map(v => v | 0)
}

/** ASCII text as blocks, after `before` bytes that are already in the state. */
function blocks(text: string, before: number): number[][] {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 255)
  const bits = (before + bytes.length) * 8
  bytes.push(128)
  while (bytes.length % 64 !== 56) bytes.push(0)
  bytes.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255)
  const words: number[] = []
  for (let i = 0; i < bytes.length; i += 4) words.push((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3])
  const out: number[][] = []
  for (let i = 0; i < words.length; i += 16) out.push(words.slice(i, i + 16))
  return out
}

/** One 32-byte block of PBKDF2-HMAC-SHA-256 as hex. The password is ASCII and at most 64 characters. */
export function pbkdf2(password: string, salt: string, rounds: number): string {
  const key: number[] = []
  for (let i = 0; i < 16; i++) {
    let word = 0
    for (let j = 0; j < 4; j++) word = (word << 8) | (i * 4 + j < password.length ? password.charCodeAt(i * 4 + j) & 255 : 0)
    key.push(word)
  }
  const inner = step(START, key.map(w => w ^ 0x36363636))
  const outer = step(START, key.map(w => w ^ 0x5c5c5c5c))
  // A digest fills half a block. The rest is padding for 64 + 32 bytes.
  const seal = (digest: number[]) => step(outer, [...digest, 0x80000000 | 0, 0, 0, 0, 0, 0, 0, 768])
  let u = seal(blocks(`${salt}\u0000\u0000\u0000\u0001`, 64).reduce(step, inner))
  const sum = u.slice()
  for (let r = 1; r < rounds; r++) {
    u = seal(step(inner, [...u, 0x80000000 | 0, 0, 0, 0, 0, 0, 0, 768]))
    for (let i = 0; i < 8; i++) sum[i] ^= u[i]
  }
  return sum.map(v => (v >>> 0).toString(16).padStart(8, "0")).join("")
}

/** What the app saves for a new PIN: `v1$rounds$salt$hash`. */
export function sealPin(pin: string, salt: string): string {
  if (!PIN.test(pin)) throw new Error("A PIN has 4 to 8 digits")
  return `v1$${ROUNDS}$${salt}$${pbkdf2(pin, salt, ROUNDS)}`
}

/** Whether the PIN matches. A saved value that this version cannot read matches nothing. */
export function opensPin(pin: string, saved: string): boolean {
  const [version, rounds, salt, hash] = saved.split("$")
  if (version !== "v1" || !PIN.test(pin) || !hash || !(Number(rounds) > 0)) return false
  return pbkdf2(pin, salt, Number(rounds)) === hash
}
