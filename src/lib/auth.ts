const SESSION_KEY = 'divitrack:session'
const PBKDF2_ITERATIONS = 120_000
const PASSWORD_SALT_HEX = '33670bdeeb45f1a9f389f2ea50263e0c'
const PASSWORD_HASH_HEX = 'cfd5baff94ad82a71db5d5ee21d58eaf11d33173ece698993b6ec858de09ed03'
const USERNAME_HASHES = new Set([
  'ccc68482d9e0eee0789e64c7674421076738f8836857ea89bcd0afb832bf3fc3',
  'bc3fafdb3abbcdf78aaf40a184f12299919d5b8829e394ec8a21ecfbc0404f65',
  '87d4d6f921a3234d29e0d50bb03d18853ed384321ffe1127b9edb5a9cd4c4582',
  'ffa8efaa9808f1029ced4535bf1e93e6507e41158d70342f845b404f5c8d4862',
  '3679037da51243a6b5922280720515bf8c924d4388edd4c2c4e7ac893f981447',
])

export type LoginFailure = 'empty' | 'user' | 'password'

export interface AuthSession {
  user: string
  issuedAt: string
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2))
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}

function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let mismatch = 0
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return mismatch === 0
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return bytesToHex(new Uint8Array(digest))
}

export async function derivePasswordHash(password: string, saltHex = PASSWORD_SALT_HEX): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

export async function verifyCredentials(
  username: string,
  password: string,
): Promise<{ ok: true; user: string } | { ok: false; reason: LoginFailure }> {
  const normalizedUser = normalizeUsername(username)
  if (!normalizedUser || !password) {
    return { ok: false, reason: 'empty' }
  }

  const userHash = await sha256Hex(normalizedUser)
  if (!USERNAME_HASHES.has(userHash)) {
    return { ok: false, reason: 'user' }
  }

  const passwordHash = await derivePasswordHash(password)
  if (!timingSafeEqual(passwordHash, PASSWORD_HASH_HEX)) {
    return { ok: false, reason: 'password' }
  }

  return { ok: true, user: username.trim() }
}

export function readSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (!parsed.user || !parsed.issuedAt) return null
    return { user: parsed.user, issuedAt: parsed.issuedAt }
  } catch {
    return null
  }
}

export function writeSession(user: string): AuthSession {
  const session = { user, issuedAt: new Date().toISOString() }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
}
