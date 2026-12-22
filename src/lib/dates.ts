import type { ISODate } from '../types'

const SAO_PAULO = 'America/Sao_Paulo'

export function todayISO(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isISODate(value: string | null | undefined): value is ISODate {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))
}

export function compareISODate(a: ISODate, b: ISODate): number {
  return a.localeCompare(b)
}

export function monthKey(date: ISODate): string {
  return date.slice(0, 7)
}

export function yearOf(date: ISODate): number {
  return Number(date.slice(0, 4))
}

export function monthOf(date: ISODate): number {
  return Number(date.slice(5, 7))
}

export function formatDateBR(date: ISODate | null | undefined): string {
  if (!date || !isISODate(date)) return '—'
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

export function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return 'Nunca atualizado'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Nunca atualizado'
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: SAO_PAULO,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

export function apiDateToISO(value: string | null | undefined): ISODate | null {
  if (!value) return null
  if (isISODate(value)) return value
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)
}

export function addMonths(date: ISODate, months: number): ISODate {
  const [year, month, day] = date.split('-').map(Number)
  const utc = new Date(Date.UTC(year, month - 1 + months, day))
  const yyyy = utc.getUTCFullYear()
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(utc.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function monthLabel(month: number): string {
  return [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ][month - 1] ?? String(month)
}

export function shortMonthLabel(month: number): string {
  return ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][month - 1] ?? String(month)
}
