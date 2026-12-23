export const categories = {
  feed: 'Ração',
  medicine: 'Medicamentos',
  milking: 'Produtos de ordenha',
  energy: 'Energia',
  fuel: 'Combustível',
  maintenance: 'Manutenção',
  other: 'Outros'
}
export type Category = keyof typeof categories | `custom:${string}`
export const categoryName = (key: Category) =>
  key.startsWith('custom:') ? key.slice(7) : categories[key as keyof typeof categories] || 'Outros'

export function resolveCategory(label: string, available: Category[]): Category {
  const clean = label.trim().replace(/\s+/g,' ')
  return available.find(k=>categoryName(k).localeCompare(clean,'pt-BR',{sensitivity:'base'})===0) ?? `custom:${clean}`
}
export type Expense = {
  id: string
  category: Category
  date: string
  cents: number
  note: string
}

export function localDate(date: Date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
}
export function moveMonth(month: string, offset: number) {
  const [y,m] = month.split('-').map(Number)
  return localDate(new Date(y,m-1+offset,1)).slice(0,7)
}
export function monthLabel(month: string) {
  const date = new Date(month+'-01T12:00:00')
  const name = date.toLocaleDateString('pt-BR',{month:'long'})
  return name[0].toUpperCase()+name.slice(1)+' '+month.slice(0,4)
}
export function summarize(items: Expense[], month: string) {
  const rows = items.filter(e=>e.date.slice(0,7)===month).sort((a,b)=>b.date.localeCompare(a.date))
  return {rows, total: rows.reduce((sum,item)=>sum+item.cents,0)}
}

export function annualExpenses(items: Expense[], year: string) {
  const months = Array.from({length:12}, (_,i)=>({
    key: year+'-'+String(i+1).padStart(2,'0'),
    value: 0
  }))
  for (const item of items) {
    const month = months[Number(item.date.slice(5,7))-1]
    if (month && month.key === item.date.slice(0,7)) month.value += item.cents
  }
  return months
}

export function monthlyBalance(revenue: number, expenses: number) {
  const balance = revenue - expenses
  return {
    balance,
    margin: revenue > 0 ? balance / revenue : null,
    spent: revenue > 0 ? Math.min(expenses / revenue, 1) : expenses ? 1 : 0
  }
}
