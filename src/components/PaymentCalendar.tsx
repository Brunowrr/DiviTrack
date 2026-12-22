import { formatBRL } from '../lib/money'
import type { Receipt } from '../types'

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

function mondayOffset(year: number, month: number) {
  const weekday = new Date(year, month - 1, 1).getDay()
  return weekday === 0 ? 6 : weekday - 1
}

export function PaymentCalendar({
  receipts,
  year,
  month,
  selectedDay,
  onSelectDay,
  onSelectReceipt,
  detailed = false,
  dateField = 'paymentDate',
}: {
  receipts: Receipt[]
  year: number
  month: number
  selectedDay?: number | null
  onSelectDay?: (day: number) => void
  onSelectReceipt?: (receipt: Receipt) => void
  detailed?: boolean
  dateField?: 'paymentDate' | 'comDate'
}) {
  const totalDays = daysInMonth(year, month)
  const offset = mondayOffset(year, month)
  const byDay = new Map<number, Receipt[]>()

  for (const receipt of receipts) {
    const date = dateField === 'comDate' ? receipt.comDate : receipt.paymentDate
    if (!date) continue
    const [receiptYear, receiptMonth, receiptDay] = date.split('-').map(Number)
    if (receiptYear !== year || receiptMonth !== month) continue
    const list = byDay.get(receiptDay) ?? []
    list.push(receipt)
    byDay.set(receiptDay, list)
  }

  return (
    <article className="calendar-panel">
      <div className="panel-head">
        <h2>{dateField === 'comDate' ? 'Datas com do mês' : 'Calendário do mês'}</h2>
        <p className="muted">
          {dateField === 'comDate'
            ? 'Somente datas com já registradas. A quantidade elegível segue essa data.'
            : 'Somente pagamentos já registrados. Valores futuros não são garantidos.'}
        </p>
      </div>
      <div className="calendar-grid">
        {WEEKDAYS.map((day) => (
          <div key={day} className="calendar-weekday">
            {day}
          </div>
        ))}
        {Array.from({ length: offset }, (_, index) => (
          <div key={`empty-${index}`} className="calendar-day empty" />
        ))}
        {Array.from({ length: totalDays }, (_, index) => {
          const day = index + 1
          const items = byDay.get(day) ?? []
          const total = items.reduce((sum, receipt) => sum + receipt.netAmount, 0)
          const className = [
            'calendar-day',
            items.length > 0 ? 'has-pay' : '',
            selectedDay === day ? 'selected' : '',
            onSelectDay ? 'clickable' : '',
          ]
            .filter(Boolean)
            .join(' ')

          const content = (
            <>
              <strong>{day}</strong>
              {items.length > 0 ? <small>{formatBRL(total)}</small> : null}
              {detailed
                ? items.slice(0, 3).map((receipt) => (
                    <button
                      key={receipt.id}
                      type="button"
                      className="calendar-event"
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectReceipt?.(receipt)
                      }}
                    >
                      {receipt.ticker}
                    </button>
                  ))
                : null}
            </>
          )

          return (
            <div
              key={day}
              className={className}
              onClick={onSelectDay ? () => onSelectDay(day) : undefined}
              onKeyDown={
                onSelectDay
                  ? (event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onSelectDay(day)
                      }
                    }
                  : undefined
              }
              role={onSelectDay ? 'button' : undefined}
              tabIndex={onSelectDay ? 0 : undefined}
            >
              {content}
            </div>
          )
        })}
      </div>
    </article>
  )
}
