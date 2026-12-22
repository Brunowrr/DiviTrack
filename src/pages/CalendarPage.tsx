import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { PaymentCalendar } from '../components/PaymentCalendar'
import { ReceiptDetail } from '../components/ReceiptDetail'
import { StatusBadge } from '../components/StatusBadge'
import { TypeBadge } from '../components/TypeBadge'
import { formatDateBR, monthLabel, todayISO, yearOf } from '../lib/dates'
import { calendarComEvents, calendarEvents, upcomingPayments } from '../lib/income'
import { SOURCE_LABEL } from '../lib/labels'
import { hasNoEntitlement, noEntitlementReason } from '../lib/entitlement'
import { formatBRL } from '../lib/money'
import { receivedAmount } from '../lib/receipts'
import { useAppStore } from '../store/useAppStore'
import type { Receipt } from '../types'

type CalendarView = 'pagamentos' | 'datas-com' | 'proximos' | 'recebidos'

const VIEWS: Array<{ id: CalendarView; label: string }> = [
  { id: 'pagamentos', label: 'Pagamentos do mês' },
  { id: 'datas-com', label: 'Datas com' },
  { id: 'proximos', label: 'Próximos pagamentos' },
  { id: 'recebidos', label: 'Já recebidos' },
]

export function CalendarPage() {
  const { state, confirmPayment } = useAppStore()
  const today = todayISO()
  const [year, setYear] = useState(yearOf(today))
  const [month, setMonth] = useState(Number(today.slice(5, 7)))
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [selected, setSelected] = useState<Receipt | null>(null)
  const [view, setView] = useState<CalendarView>('pagamentos')
  const proventoById = useMemo(
    () => new Map(state.proventos.map((provento) => [provento.id, provento])),
    [state.proventos],
  )
  const selectedProvento = selected ? proventoById.get(selected.proventoId) : undefined

  const paymentEvents = useMemo(() => calendarEvents(state.receipts, year, month), [month, state.receipts, year])
  const comEvents = useMemo(() => calendarComEvents(state.receipts, year, month), [month, state.receipts, year])
  const upcoming = useMemo(() => upcomingPayments(state.receipts, today), [state.receipts, today])
  const receivedEvents = useMemo(
    () => paymentEvents.filter((receipt) => receipt.status === 'pago'),
    [paymentEvents],
  )

  const calendarReceipts = view === 'datas-com' ? comEvents : view === 'recebidos' ? receivedEvents : paymentEvents
  const dateField = view === 'datas-com' ? 'comDate' : 'paymentDate'
  const monthEvents =
    view === 'proximos'
      ? upcoming
      : selectedDay
        ? calendarReceipts.filter((receipt) => {
            const date = dateField === 'comDate' ? receipt.comDate : receipt.paymentDate
            return Number(date?.slice(8, 10)) === selectedDay
          })
        : calendarReceipts

  function shiftMonth(delta: number) {
    const date = new Date(year, month - 1 + delta, 1)
    setYear(date.getFullYear())
    setMonth(date.getMonth() + 1)
    setSelectedDay(null)
  }

  return (
    <section className="page">
      <PageHeader
        eyebrow="Agenda"
        title="Calendário financeiro"
        description="Próximos pagamentos, datas com, valores por ativo e eventos já recebidos. Clique em um evento para ver a fonte e os detalhes."
        actions={
          view === 'proximos' ? null : (
            <div className="card-actions">
              <button type="button" className="btn btn-ghost" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
                <ChevronLeft size={16} />
              </button>
              <strong>
                {monthLabel(month)} {year}
              </strong>
              <button type="button" className="btn btn-ghost" onClick={() => shiftMonth(1)} aria-label="Próximo mês">
                <ChevronRight size={16} />
              </button>
            </div>
          )
        }
      />

      <div className="toolbar">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? 'chip active' : 'chip'}
            onClick={() => {
              setView(item.id)
              setSelectedDay(null)
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {view === 'proximos' ? null : (
        <PaymentCalendar
          receipts={calendarReceipts}
          year={year}
          month={month}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
          onSelectReceipt={setSelected}
          detailed
          dateField={dateField}
        />
      )}

      {monthEvents.length === 0 ? (
        <EmptyState
          title={view === 'proximos' ? 'Nenhum pagamento futuro registrado' : 'Nenhum evento neste recorte'}
          description="O calendário só mostra datas e valores informados pela fonte. Campos ausentes permanecem em branco."
        />
      ) : (
        <div className="event-list compact-events">
          {monthEvents.map((receipt) => {
            const source = proventoById.get(receipt.proventoId)?.source
            const stock = receipt.stockId
              ? state.stocks.find((item) => item.id === receipt.stockId)
              : state.stocks.find((item) => item.ticker === receipt.ticker)
            const reason = noEntitlementReason(receipt, stock, state.movements)
            return (
              <div key={receipt.id} className="event-card event-row">
                <button type="button" className="linkish" onClick={() => setSelected(receipt)}>
                  <p className="ticker">{receipt.ticker}</p>
                  <strong>{receipt.companyName}</strong>
                </button>
                <TypeBadge type={receipt.type} />
                <span className="money">
                  {reason || formatBRL(receipt.status === 'pago' ? receivedAmount(receipt) : receipt.netAmount)}
                </span>
                <span>Com {formatDateBR(receipt.comDate)}</span>
                <span>Paga {formatDateBR(receipt.paymentDate)}</span>
                <span>{source ? SOURCE_LABEL[source] : 'Não identificada'}</span>
                <StatusBadge status={receipt.status} />
                {receipt.status !== 'pago' && !hasNoEntitlement(receipt) ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => confirmPayment(receipt.id, today)}
                  >
                    Confirmar
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {selected ? (
        <Modal title={`${selected.ticker} · ${formatDateBR(selected.paymentDate)}`} onClose={() => setSelected(null)}>
          <ReceiptDetail
            receipt={selected}
            source={selectedProvento?.source}
            importedAt={selectedProvento?.importedAt}
            reason={noEntitlementReason(
              selected,
              selected.stockId
                ? state.stocks.find((item) => item.id === selected.stockId)
                : state.stocks.find((item) => item.ticker === selected.ticker),
              state.movements,
            )}
            onConfirm={
              selected.status !== 'pago' && !hasNoEntitlement(selected)
                ? () => {
                    confirmPayment(selected.id, today)
                    setSelected(null)
                  }
                : undefined
            }
          />
        </Modal>
      ) : null}
    </section>
  )
}
