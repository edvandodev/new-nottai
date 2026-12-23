export function parseCents(value: string) {
  const input = value.trim().replace(/^R\$\s*/, '')
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(input) && !/^\d+\.\d{1,2}$/.test(input)) return 0
  const normalized = /^\d+\.\d{1,2}$/.test(input) ? input : input.replaceAll('.', '').replace(',', '.')
  const cents = Math.round(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : 0
}

const formatter = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'})
export const money = (cents: number) => formatter.format(cents / 100)
