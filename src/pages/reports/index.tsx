import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Milk, Wallet, Calculator } from 'lucide-react'
import './reports.css'
import type { Client, Payment, Sale } from '@/types'
import '../../styles/theme-flat.css'

type ReportsPageProps = {
  sales: Sale[]
  payments: Payment[]
  clients: Client[]
}

const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const MONTHS_FULL = [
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
  'Dezembro'
]

const parseDate = (
  value: string | number | Date | { seconds?: number; nanoseconds?: number }
) => {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'string') {
    const d = new Date(value.length === 10 ? value + 'T00:00:00' : value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    const millis =
      value.seconds * 1000 +
      (typeof value.nanoseconds === 'number'
        ? Math.floor(value.nanoseconds / 1_000_000)
        : 0)
    const d = new Date(millis)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

const filterSalesByMonth = (sales: Sale[], year: number, monthIndex: number) =>
  sales.filter((s) => {
    const d = parseDate(s.date as any)
    if (!d) return false
    return d.getFullYear() === year && d.getMonth() === monthIndex
  })

const getMonthlyTotals = (sales: Sale[], year: number) => {
  const totals = Array.from({ length: 12 }, () => ({ totalValue: 0, totalLiters: 0 }))
  sales.forEach((s) => {
    const d = parseDate(s.date as any)
    if (!d) return
    if (d.getFullYear() !== year) return
    const idx = d.getMonth()
    totals[idx].totalValue += s.totalValue
    totals[idx].totalLiters += s.liters
  })
  return totals
}


const liters = (n: number) => n.toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' L'
const currency = (n: number) => n.toLocaleString('pt-BR', {style:'currency', currency:'BRL'})

function Comparison({current, previous, format}: {current:number; previous:number; format:(n:number)=>string}) {
  const diff = previous > 0 ? Math.round(100 * (current - previous) / previous) : null
  return <div className="compare">
    <span>Mês anterior</span>
    <strong>{format(previous)}</strong>
    {diff !== null && <b className={diff < 0 ? 'negative' : ''}>{diff > 0 ? '+' : ''}{diff}%</b>}
  </div>
}

function Projection({days, elapsed, sold}: {days:number; elapsed:number; sold:number}) {
  const [input,setInput] = useState('')
  const manual = input.trim() !== ''
  const daily = manual ? Number(input.replace(',', '.')) : elapsed && sold > 0 ? sold / elapsed : null
  const invalid = manual && (!/^\d+([.,]\d*)?$/.test(input) || !Number.isFinite(Number(daily)*days))
  return <details className="projection">
    <summary>
      <span><Calculator size={17}/>Previsão de leite</span>
      <strong aria-live="polite">{daily !== null && !invalid ? liters(daily * days) : 'Simular'}</strong>
      <ChevronDown size={18}/>
      <small>{daily !== null && !invalid
        ? (manual ? 'Ordenha' : 'Vendas') + ' · ' + liters(daily) + '/dia × ' + days + ' dias'
        : invalid ? 'Informe uma média válida.' : 'Informe a média diária'}</small>
    </summary>
    <label>Média da ordenha
      <span><input inputMode="decimal" placeholder="Ex. 250" value={input} maxLength={12} onChange={e=>setInput(e.target.value)} aria-invalid={invalid}/>L/dia</span>
    </label>
    {manual ? <button onClick={()=>setInput('')}>Limpar simulação</button> : daily !== null &&
      <small>Base de cálculo: vendas dos últimos {elapsed} {elapsed === 1 ? 'dia' : 'dias'}.</small>}
  </details>
}

function SalesChart({months, month, onSelect}: {
  months: ReturnType<typeof getMonthlyTotals>
  month: number
  onSelect: (month: number) => void
}) {
  const plot = useRef<HTMLDivElement>(null)
  const maximum = Math.max(...months.map(entry => entry.totalValue), 1)
  const current = months[month]

  useLayoutEffect(() => {
    const el = plot.current
    if (!el) return
    const center = () => {
      el.scrollLeft = (month + 0.5) * el.scrollWidth / months.length - el.clientWidth / 2
    }
    center()
    const observer = new ResizeObserver(center)
    observer.observe(el)
    return () => observer.disconnect()
  }, [month, months.length])

  return <section className="paper sales-chart" aria-label="Valor das vendas por mês">
    <div className="chart-summary" aria-live="polite">
      <strong>{MONTHS_FULL[month]}</strong>
      <span><b>{currency(current.totalValue)}</b> · {liters(current.totalLiters)}</span>
    </div>
    <div ref={plot} className="chart-plot">
      {months.map((entry, i) => (
        <button key={i} aria-pressed={month === i} onClick={() => onSelect(i)}
          aria-label={[MONTHS_FULL[i], currency(entry.totalValue), liters(entry.totalLiters)].join(', ')}>
          <span className="bar-track">
            <span style={{height: (entry.totalValue / maximum * 100) + '%'}} />
          </span>
          {MONTHS_SHORT[i]}
        </button>
      ))}
    </div>
  </section>
}

export function ReportsPage({sales, payments}: ReportsPageProps) {
  const today = new Date()
  const [period,setPeriod] = useState(()=>new Date(today.getFullYear(),today.getMonth(),1))
  const year = period.getFullYear()
  const month = period.getMonth()
  const [picker,setPicker] = useState(false)
  const [pickerYear,setPickerYear] = useState(year)
  const [weekly,setWeekly] = useState(false)
  const select = (y:number,m:number)=>{
    setPeriod(new Date(y,m,1))
    setPicker(false)
  }
  const mergedSales = useMemo(() => {
    const byId = new Map<string, Sale>()
    sales.forEach((s) => byId.set(s.id, s))
    payments.forEach((p) =>
      p.salesSnapshot?.forEach((s: Sale) => {
        if (!byId.has(s.id)) byId.set(s.id, s)
      })
    )
    return Array.from(byId.values())
  }, [sales, payments])


  const months = useMemo(()=>getMonthlyTotals(mergedSales,year), [mergedSales,year])
  const annualLiters = months.reduce((sum, entry) => sum + entry.totalLiters, 0)
  const annualValue = months.reduce((sum, entry) => sum + entry.totalValue, 0)
  const current = months[month]
  const previous = month ? months[month-1] : getMonthlyTotals(mergedSales,year-1)[11]
  const days = new Date(year,month+1,0).getDate()
  const active = month === today.getMonth() && year === today.getFullYear()
  const elapsed = active ? today.getDate() : 0
  const weeks = Array.from({length:Math.ceil(days/7)},(_,i)=>({
    label: (i*7+1) + ' a ' + Math.min((i+1)*7,days) + ' de ' + MONTHS_SHORT[month].toLowerCase(),
    totalLiters:0,totalValue:0
  }))
  let sold = 0
  for(const sale of filterSalesByMonth(mergedSales,year,month)){
    const day = parseDate(sale.date)!.getDate()
    const week = weeks[Math.floor((day-1)/7)]
    week.totalLiters += sale.liters
    week.totalValue += sale.totalValue
    if(day <= elapsed) sold += sale.liters
  }
  const rows = weekly ? weeks : months.map((m,i)=>({...m,label:MONTHS_FULL[i]}))
  return <div className="reports">
    <header className="page-heading"><h1>Relatórios</h1></header>
    <h2>Resumo do período</h2>
    <section className="paper period">
      <div>
        <button aria-label="Mês anterior" onClick={()=>select(year,month-1)}><ChevronLeft/></button>
        <button aria-expanded={picker} onClick={()=>{setPickerYear(year);setPicker(!picker)}}>
          <CalendarDays size={18}/>{MONTHS_FULL[month]} {year}<ChevronDown size={16}/>
        </button>
        <button aria-label="Próximo mês" onClick={()=>select(year,month+1)}><ChevronRight/></button>
      </div>
      {picker && <>
        <div>
          <button aria-label="Ano anterior" onClick={()=>setPickerYear(pickerYear-1)}><ChevronLeft size={18}/></button>
          {pickerYear}
          <button aria-label="Próximo ano" onClick={()=>setPickerYear(pickerYear+1)}><ChevronRight size={18}/></button>
        </div>
        <div className="month-grid">{MONTHS_SHORT.map((label,i)=>
          <button key={label} aria-pressed={month===i && year===pickerYear} onClick={()=>select(pickerYear,i)}>{label}</button>)}</div>
      </>}
    </section>
    <div className="report-totals">
      <section className="metric-card lime-card"><h3><Milk size={16}/>Leite vendido</h3><strong>{liters(current.totalLiters)}</strong>
        <Comparison current={current.totalLiters} previous={previous.totalLiters} format={liters}/></section>
      <section className="metric-card ink-card"><h3><Wallet size={16}/>Valor vendido</h3><strong>{currency(current.totalValue)}</strong>
        <Comparison current={current.totalValue} previous={previous.totalValue} format={currency}/></section>
    </div>
    {(active || period > today) && <Fragment key={period.getTime()}><Projection days={days} elapsed={elapsed} sold={sold}/></Fragment>}
    <div className="section-heading"><h2>Vendas {weekly ? 'por semana' : 'em '+year}</h2>
      <div className="switch-view">
        <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>Mês</button>
        <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>Semana</button>
      </div>
    </div>
    {!weekly && months.some(m => m.totalValue > 0) &&
      <SalesChart months={months} month={month} onSelect={i => select(year,i)} />}
    <section className="paper sales-list">
      {rows.some(r=>r.totalLiters || r.totalValue) ? rows.map((row,i)=>{
        const values = <><strong>{row.label}</strong><span>{liters(row.totalLiters)}</span><b>{currency(row.totalValue)}</b></>
        return weekly ? <div key={row.label}>{values}</div> :
          <button key={row.label} aria-current={month===i} onClick={()=>{select(year,i);window.scrollTo(0,0)}}>{values}</button>
      }) : <p className="empty-note">Nenhuma venda neste período.</p>}
      {!weekly && (
        <footer className="annual-total">
          <strong>Total de {year}</strong>
          <span>{liters(annualLiters)}</span>
          <b>{currency(annualValue)}</b>
        </footer>
      )}
    </section>
  </div>
}
