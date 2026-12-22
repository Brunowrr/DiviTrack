import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { findExactTicker, searchTickers, type TickerSuggestion } from '../lib/tickerSearch'

interface TickerAutocompleteProps {
  ticker: string
  name: string
  onTickerChange: (ticker: string) => void
  onNameChange: (name: string) => void
  onSelect: (suggestion: TickerSuggestion) => void
}

export function TickerAutocomplete({
  ticker,
  name,
  onTickerChange,
  onNameChange,
  onSelect,
}: TickerAutocompleteProps) {
  const listId = useId()
  const [queryField, setQueryField] = useState<'ticker' | 'name'>('ticker')
  const [suggestions, setSuggestions] = useState<TickerSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const skipSearch = useRef(true)
  const onSelectRef = useRef(onSelect)

  const query = queryField === 'ticker' ? ticker : name

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false
      return
    }

    const term = query.trim()
    if (term.length < 2) return

    const handle = window.setTimeout(() => {
      setLoading(true)
      setMessage('')
      searchTickers(term)
        .then((results) => {
          setSuggestions(results)
          setActiveIndex(0)
          setOpen(true)
          setMessage(results.length === 0 ? 'Nenhuma ação encontrada. Você pode preencher manualmente.' : '')

          if (queryField === 'ticker') {
            const exact = findExactTicker(results, term)
            if (exact && !name.trim()) {
              skipSearch.current = true
              onSelectRef.current(exact)
              setOpen(false)
            }
          }
        })
        .catch((error: unknown) => {
          setSuggestions([])
          setOpen(false)
          setMessage(error instanceof Error ? error.message : 'Não foi possível buscar agora.')
        })
        .finally(() => setLoading(false))
    }, 250)

    return () => window.clearTimeout(handle)
  }, [name, query, queryField])

  function choose(suggestion: TickerSuggestion) {
    skipSearch.current = true
    onSelectRef.current(suggestion)
    setOpen(false)
    setSuggestions([])
    setMessage('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => (current + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) => (current - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(suggestions[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="ticker-search">
      <label>
        Código da ação
        <input
          value={ticker}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && queryField === 'ticker'}
          aria-controls={listId}
          placeholder="Ex.: PETR4"
          onFocus={() => setQueryField('ticker')}
          onChange={(event) => {
            const value = event.target.value.toUpperCase()
            skipSearch.current = false
            setQueryField('ticker')
            onTickerChange(value)
            if (value.trim().length < 2) {
              setSuggestions([])
              setOpen(false)
              setMessage('')
            }
          }}
          onKeyDown={handleKeyDown}
          required
        />
      </label>
      <label>
        Nome da empresa
        <input
          value={name}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && queryField === 'name'}
          aria-controls={listId}
          placeholder="Preenchido automaticamente"
          onFocus={() => setQueryField('name')}
          onChange={(event) => {
            const value = event.target.value
            skipSearch.current = false
            setQueryField('name')
            onNameChange(value)
            if (value.trim().length < 2) {
              setSuggestions([])
              setOpen(false)
              setMessage('')
            }
          }}
          onKeyDown={handleKeyDown}
          required
        />
      </label>
      {loading ? <p className="muted">Buscando ações...</p> : null}
      {message ? <p className="muted">{message}</p> : null}
      {open && suggestions.length > 0 ? (
        <ul className="suggest-list" id={listId} role="listbox">
          {suggestions.map((suggestion, index) => (
            <li key={suggestion.ticker}>
              <button
                type="button"
                className={index === activeIndex ? 'suggest-item active' : 'suggest-item'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(suggestion)}
              >
                {suggestion.logoUrl ? <img src={suggestion.logoUrl} alt="" /> : <span className="suggest-fallback">{suggestion.ticker.slice(0, 1)}</span>}
                <span>
                  <strong>{suggestion.ticker}</strong>
                  <small>{suggestion.name}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
