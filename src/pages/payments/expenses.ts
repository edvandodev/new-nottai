export const categories = {
  feed: 'Ração',
  medicine: 'Medicamentos',
  milking: 'Produtos de ordenha',
  other: 'Outros'
}
export type Category = keyof typeof categories
export type Expense = {
  id: string
  category: Category
  date: string
  cents: number
  note: string
}

export function parseCents(value: string) {
  const input = value.trim()
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(input) && !/^\d+\.\d{1,2}$/.test(input)) return 0
  const normalized = /^\d+\.\d{1,2}$/.test(input) ? input : input.replaceAll('.', '').replace(',', '.')
  const cents = Math.round(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : 0
}

const formatter = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'})
export const money = (cents: number) => formatter.format(cents / 100)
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
  const byCategory = {feed:0,medicine:0,milking:0,other:0}
  let total = 0
  for (const item of rows) {
    byCategory[item.category] += item.cents
    total += item.cents
  }
  return {rows,byCategory,total,share:total ? byCategory.feed/total : null}
}
