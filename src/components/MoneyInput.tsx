import React from 'react'

import { money, parseCents } from '@/services/money'

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'|'onChange'> & {
  value: string
  onValue: (value: string) => void
}

export function MoneyInput({value, onValue, ...props}: Props) {
  const cents = parseCents(value)
  return <input {...props} className={'money-field '+(props.className||'')} inputMode="decimal" placeholder="R$ 0,00"
    value={value} onChange={event=>onValue(event.target.value)}
    onFocus={event=>{
      if (!cents) return
      onValue((cents/100).toFixed(2).replace(/\.00$/, '').replace('.', ','))
      const field = event.currentTarget
      requestAnimationFrame(()=>{if (field===document.activeElement) field.select()})
    }}
    onBlur={()=>{if(cents) onValue(money(cents))}}/>
}
