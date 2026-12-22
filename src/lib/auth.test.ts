import { describe, expect, it } from 'vitest'
import { derivePasswordHash, normalizeUsername, sha256Hex, verifyCredentials } from './auth'

describe('autenticação local', () => {
  it('normaliza o usuário sem diferenciar maiúsculas', () => {
    expect(normalizeUsername('  Bruno ')).toBe('bruno')
    expect(normalizeUsername('  Bruno   WR ')).toBe('bruno wr')
  })

  it('gera hashes estáveis para usuário e senha de teste', async () => {
    expect(await sha256Hex('bruno')).toHaveLength(64)
    expect(await derivePasswordHash('senha-de-teste', '00112233445566778899aabbccddeeff')).toHaveLength(64)
  })

  it('recusa campos vazios, usuário inválido e senha inválida', async () => {
    await expect(verifyCredentials('', '')).resolves.toEqual({ ok: false, reason: 'empty' })
    await expect(verifyCredentials('visitante', 'qualquer')).resolves.toEqual({ ok: false, reason: 'user' })
    await expect(verifyCredentials('Bruno', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
    await expect(verifyCredentials('WR', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
    await expect(verifyCredentials('Bruno WR', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
    await expect(verifyCredentials('Bruno, WR', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
    await expect(verifyCredentials('brunowr', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
    await expect(verifyCredentials('BrunoWR', 'senha-errada')).resolves.toEqual({ ok: false, reason: 'password' })
  })
})
