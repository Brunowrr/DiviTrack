import { useState } from 'react'
import { companyLogoUrl } from '../lib/logos'

export function CompanyLogo({ ticker, name }: { ticker: string; name: string }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <span className="company-logo fallback" aria-hidden="true">
        {ticker.slice(0, 1)}
      </span>
    )
  }

  return (
    <img
      className="company-logo"
      src={companyLogoUrl(ticker)}
      alt={`Logo de ${name}`}
      onError={() => setFailed(true)}
    />
  )
}
