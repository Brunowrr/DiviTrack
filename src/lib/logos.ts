import { normalizeTicker } from './ids'

export function companyLogoUrl(ticker: string): string {
  return `https://icons.brapi.dev/icons/${encodeURIComponent(normalizeTicker(ticker))}.svg`
}
