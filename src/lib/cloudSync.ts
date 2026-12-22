import type { AppState } from '../types'
import {
  CLOUD_UPDATED_AT_KEY,
  MANTLE_BASE,
  MANTLE_NAMESPACE,
  MANTLE_PORTFOLIO_PATH,
  MANTLE_KEY,
  MANTLE_PREVIOUS_PATH,
  SYNC_KEY_STORAGE,
  SYNC_SALT_HEX,
} from './cloudConfig'
import { createEmptyState, saveState } from './storage'

const PBKDF2_ITERATIONS = 210_000

export interface CloudEnvelope {
  v: 1
  updatedAt: string
  iv: string
  data: string
}

export interface MergeDecision {
  state: AppState
  source: 'local' | 'remote'
  shouldUpload: boolean
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2))
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}

function publicState(state: AppState): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      brapiToken: '',
      dadosB3ApiKey: '',
    },
  }
}

export function hasPortfolioData(state: AppState): boolean {
  return state.stocks.length > 0 || state.movements.length > 0 || state.proventos.length > 0 || state.receipts.length > 0
}

export function portfolioRichness(state: AppState): number {
  return state.stocks.length * 1000 + state.receipts.length + state.proventos.length + state.movements.length
}

export function readCloudUpdatedAt(): string | null {
  return localStorage.getItem(CLOUD_UPDATED_AT_KEY)
}

export function writeCloudUpdatedAt(value: string): void {
  localStorage.setItem(CLOUD_UPDATED_AT_KEY, value)
}

export function hasSyncKey(): boolean {
  return Boolean(localStorage.getItem(SYNC_KEY_STORAGE))
}

export function clearSyncKey(): void {
  localStorage.removeItem(SYNC_KEY_STORAGE)
}

async function deriveSyncKeyBytes(password: string): Promise<Uint8Array<ArrayBuffer>> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(SYNC_SALT_HEX),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    material,
    256,
  )
  return new Uint8Array(bits)
}

async function importAesKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function rememberSyncKey(password: string): Promise<void> {
  const raw = await deriveSyncKeyBytes(password)
  localStorage.setItem(SYNC_KEY_STORAGE, bytesToBase64(raw))
}

async function readAesKey(): Promise<CryptoKey | null> {
  const stored = localStorage.getItem(SYNC_KEY_STORAGE)
  if (!stored) return null
  return importAesKey(base64ToBytes(stored))
}

async function gzipText(value: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([value]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function gunzipText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

export async function encryptState(state: AppState, updatedAt: string, key?: CryptoKey): Promise<CloudEnvelope> {
  const aesKey = key ?? (await readAesKey())
  if (!aesKey) throw new Error('Sincronização indisponível. Entre novamente.')
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)))
  const compressed = await gzipText(JSON.stringify(publicState(state)))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, compressed)
  return {
    v: 1,
    updatedAt,
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipher)),
  }
}

export async function decryptEnvelope(envelope: CloudEnvelope, key?: CryptoKey): Promise<AppState> {
  const aesKey = key ?? (await readAesKey())
  if (!aesKey) throw new Error('Sincronização indisponível. Entre novamente.')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    aesKey,
    base64ToBytes(envelope.data),
  )
  const parsed: unknown = JSON.parse(await gunzipText(new Uint8Array(plain)))
  if (!parsed || typeof parsed !== 'object') throw new Error('Carteira sincronizada inválida.')
  const candidate = parsed as Partial<AppState>
  if (
    candidate.version !== 1 ||
    !Array.isArray(candidate.stocks) ||
    !Array.isArray(candidate.movements) ||
    !Array.isArray(candidate.proventos) ||
    !Array.isArray(candidate.receipts) ||
    !candidate.settings
  ) {
    throw new Error('Carteira sincronizada inválida.')
  }
  return {
    ...createEmptyState(),
    ...candidate,
    settings: {
      ...createEmptyState().settings,
      ...candidate.settings,
      brapiToken: '',
      dadosB3ApiKey: '',
    },
  }
}

function isEnvelope(value: unknown): value is CloudEnvelope {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<CloudEnvelope>
  return candidate.v === 1 && typeof candidate.updatedAt === 'string' && typeof candidate.iv === 'string' && typeof candidate.data === 'string'
}

async function mantleRequest(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (init?.body) headers.set('Content-Type', 'application/json')
  const mantleKey = MANTLE_KEY
  if (mantleKey) headers.set('X-Mantle-Key', mantleKey)
  return fetch(`${MANTLE_BASE}/${MANTLE_NAMESPACE}/${path}`, { ...init, headers })
}

export async function downloadCloudEnvelope(): Promise<CloudEnvelope | null> {
  const response = await mantleRequest(MANTLE_PORTFOLIO_PATH)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Não foi possível ler a carteira sincronizada.')
  const parsed: unknown = await response.json()
  if (!isEnvelope(parsed)) throw new Error('Carteira sincronizada inválida.')
  return parsed
}

export async function uploadCloudEnvelope(envelope: CloudEnvelope): Promise<void> {
  const current = await downloadCloudEnvelope()
  if (current) {
    await mantleRequest(MANTLE_PREVIOUS_PATH, {
      method: 'POST',
      body: JSON.stringify(current),
    })
  }
  const response = await mantleRequest(MANTLE_PORTFOLIO_PATH, {
    method: 'POST',
    body: JSON.stringify(envelope),
  })
  if (!response.ok) throw new Error('Não foi possível salvar a carteira na sincronização.')
  writeCloudUpdatedAt(envelope.updatedAt)
}

export function mergePortfolioStates(
  local: AppState,
  remote: AppState | null,
  localUpdatedAt: string | null,
  remoteUpdatedAt: string | null,
): MergeDecision {
  if (!remote) {
    return {
      state: local,
      source: 'local',
      shouldUpload: hasPortfolioData(local),
    }
  }

  if (!hasPortfolioData(remote)) {
    if (
      hasPortfolioData(local) &&
      remoteUpdatedAt &&
      localUpdatedAt &&
      remoteUpdatedAt > localUpdatedAt
    ) {
      return { state: remote, source: 'remote', shouldUpload: false }
    }
    return {
      state: local,
      source: 'local',
      shouldUpload: hasPortfolioData(local),
    }
  }

  if (!hasPortfolioData(local)) {
    return { state: remote, source: 'remote', shouldUpload: false }
  }

  if (!localUpdatedAt && portfolioRichness(local) >= portfolioRichness(remote)) {
    return { state: local, source: 'local', shouldUpload: true }
  }

  if (remoteUpdatedAt && localUpdatedAt && remoteUpdatedAt > localUpdatedAt) {
    return { state: remote, source: 'remote', shouldUpload: false }
  }

  if (remoteUpdatedAt && !localUpdatedAt && portfolioRichness(remote) > portfolioRichness(local)) {
    return { state: remote, source: 'remote', shouldUpload: false }
  }

  return { state: local, source: 'local', shouldUpload: true }
}

export async function hydrateFromCloud(local: AppState): Promise<AppState> {
  if (!hasSyncKey()) return local
  try {
    const envelope = await downloadCloudEnvelope()
    const remote = envelope ? await decryptEnvelope(envelope) : null
    const remoteWithLocalSecrets = remote
      ? {
          ...remote,
          settings: {
            ...remote.settings,
            brapiToken: local.settings.brapiToken,
            dadosB3ApiKey: local.settings.dadosB3ApiKey,
          },
        }
      : null
    const decision = mergePortfolioStates(local, remoteWithLocalSecrets, readCloudUpdatedAt(), envelope?.updatedAt ?? null)
    if (decision.source === 'remote') {
      saveState(decision.state)
      if (envelope) writeCloudUpdatedAt(envelope.updatedAt)
      return decision.state
    }
    if (decision.shouldUpload) {
      const updatedAt = new Date().toISOString()
      await uploadCloudEnvelope(await encryptState(decision.state, updatedAt))
    }
    return decision.state
  } catch {
    return local
  }
}

export async function pushStateToCloud(state: AppState): Promise<void> {
  if (!hasSyncKey()) return
  const updatedAt = new Date().toISOString()
  await uploadCloudEnvelope(await encryptState(state, updatedAt))
}

export async function pullNewerCloudState(local: AppState): Promise<AppState | null> {
  if (!hasSyncKey()) return null
  const envelope = await downloadCloudEnvelope()
  if (!envelope) return null
  const localUpdatedAt = readCloudUpdatedAt()
  if (localUpdatedAt && envelope.updatedAt <= localUpdatedAt) return null
  const remote = await decryptEnvelope(envelope)
  const restored = {
    ...remote,
    settings: {
      ...remote.settings,
      brapiToken: local.settings.brapiToken,
      dadosB3ApiKey: local.settings.dadosB3ApiKey,
    },
  }
  if (!hasPortfolioData(restored) && hasPortfolioData(local) && localUpdatedAt && envelope.updatedAt <= localUpdatedAt) {
    return null
  }
  saveState(restored)
  writeCloudUpdatedAt(envelope.updatedAt)
  return restored
}
