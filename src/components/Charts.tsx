import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { shortMonthLabel } from '../lib/dates'
import { formatBRL } from '../lib/money'

interface Point {
  month: number
  total?: number
  cumulative?: number
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value?: number; name?: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      <strong>{formatBRL(typeof payload[0].value === 'number' ? payload[0].value : 0)}</strong>
      <small>{payload[0].name}</small>
    </div>
  )
}

function axisMoney(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    compactDisplay: 'short',
  }).format(value)
}

export function MonthlyBarChart({ data }: { data: Point[] }) {
  const chartData = data.map((item) => ({
    name: shortMonthLabel(item.month),
    total: item.total ?? 0,
  }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="monthlyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--cyan)" stopOpacity={0.38} />
              <stop offset="100%" stopColor="var(--cyan)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted)" tickFormatter={axisMoney} width={48} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--cyan)', strokeOpacity: 0.35 }} />
          <Legend verticalAlign="top" align="right" iconType="circle" />
          <Area
            type="monotone"
            dataKey="total"
            name="Recebido"
            stroke="var(--cyan)"
            strokeWidth={2.6}
            fill="url(#monthlyFill)"
            animationDuration={800}
            activeDot={{ r: 5, strokeWidth: 0, fill: 'var(--purple)' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function GoalChart({
  data,
}: {
  data: Array<{ month: number; received: number; goal: number }>
}) {
  const chartData = data.map((item) => ({
    name: shortMonthLabel(item.month),
    received: item.received,
    goal: item.goal,
  }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted)" tickFormatter={axisMoney} width={48} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--accent-soft)' }} />
          <Legend verticalAlign="top" align="right" iconType="circle" />
          <Bar dataKey="received" name="Recebido" fill="var(--cyan)" radius={[8, 8, 0, 0]} animationDuration={800} />
          <Line type="monotone" dataKey="goal" name="Meta" stroke="var(--purple)" strokeWidth={2.4} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function EvolutionLineChart({ data }: { data: Point[] }) {
  const chartData = data.map((item) => ({
    name: shortMonthLabel(item.month),
    cumulative: item.cumulative ?? 0,
  }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="evolutionFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--purple)" stopOpacity={0.4} />
              <stop offset="100%" stopColor="var(--petroleum)" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} axisLine={false} />
          <YAxis stroke="var(--muted)" tickFormatter={axisMoney} width={48} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--purple)', strokeOpacity: 0.35 }} />
          <Legend verticalAlign="top" align="right" iconType="circle" />
          <Area
            type="monotone"
            dataKey="cumulative"
            name="Acumulado"
            stroke="var(--purple)"
            strokeWidth={2.8}
            fill="url(#evolutionFill)"
            animationDuration={900}
            activeDot={{ r: 5, strokeWidth: 0, fill: 'var(--cyan)' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function AllocationChart({
  data,
}: {
  data: Array<{ name: string; value: number; color: string }>
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const chartData = total > 0 ? data : data.map((item) => ({ ...item, value: 0 }))

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            innerRadius={58}
            outerRadius={84}
            paddingAngle={3}
            animationDuration={800}
          >
            {chartData.map((item) => (
              <Cell key={item.name} fill={item.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="alloc-legend">
        {data.map((item) => (
          <div key={item.name}>
            <span>
              <i className="alloc-swatch" style={{ background: item.color }} />
              {item.name}
            </span>
            <strong className="money">{formatBRL(item.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}
