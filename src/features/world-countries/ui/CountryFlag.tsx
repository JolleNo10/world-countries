import { useState } from 'react'
import type { CountryId } from '@/features/world-countries/data/countries'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'

export function CountryFlag({ countryId, alt, className = '' }: {
  countryId: CountryId
  alt: string
  className?: string
}) {
  const src = getCountryFlagUrl(countryId)
  const [failedSrc, setFailedSrc] = useState<string>()
  return (
    <span className={`grid min-w-0 place-items-center ${className}`}>
      {src && src !== failedSrc
        ? <img src={src} alt={alt} onError={() => setFailedSrc(src)} className="size-full min-h-0 min-w-0 object-contain" />
        : <span className="text-sm text-zinc-400">Flag unavailable</span>}
    </span>
  )
}
