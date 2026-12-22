import React from 'react'

type StatCardProps = {
  label: string
  value: string
  variant?: 'accent' | 'neutral' | 'tinted'
  valueTone?: 'accent' | 'neutral'
  headerAction?: React.ReactNode
  helperText?: string
  accentTone?: 'green' | 'lime'
  accentColor?: string
  backgroundTintColor?: string
  borderColor?: string
  icon?: React.ReactNode
}

export function StatCard({
  label,
  value,
  variant = 'neutral',
  valueTone,
  headerAction,
  helperText,
  accentTone,
  accentColor,
  backgroundTintColor,
  borderColor,
  icon
}: StatCardProps) {
  const isTinted =
    variant === 'tinted' || accentColor || backgroundTintColor || borderColor || icon
  const isAccent = variant === 'accent'
  const resolvedTone = valueTone ?? 'neutral'
  const accentBase = accentColor ?? 'var(--accent, #b8ff2c)'
  const valueColor = resolvedTone === 'accent' ? accentBase : 'var(--text)'

  if (isTinted) {
    const bgTint = backgroundTintColor ?? 'rgba(124, 205, 42, 0.12)'
    const borderTint = borderColor ?? 'rgba(124, 205, 42, 0.32)'

    return (
      <div
        className='rounded-2xl border p-4 flex flex-col'
        style={{
          background: bgTint,
          borderColor: borderTint,
          boxShadow: `0 12px 28px -26px ${accentBase}`,
          color: 'var(--text)'
        }}
      >
        <div className='flex items-center justify-between gap-3'>
          <div className='flex items-center gap-2 min-w-0'>
            {icon && <div className='shrink-0'>{icon}</div>}
            <span
              className='text-[13px] font-semibold truncate'
              style={{ color: accentBase }}
            >
              {label}
            </span>
          </div>
          {headerAction && <div className='shrink-0'>{headerAction}</div>}
        </div>

        <span
          className='block mt-2 text-[28px] font-extrabold leading-tight'
          style={{ color: valueColor }}
        >
          {value}
        </span>

        {helperText && (
          <span className='text-xs mt-1' style={{ color: 'var(--muted)' }}>
            {helperText}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className={`metric-card p-4 flex flex-col gap-2 relative ${isAccent && accentTone === 'lime' ? 'lime-card' : 'ink-card'}`}>
      <span className='text-xs font-medium min-h-8 pr-7' style={{ color: 'var(--muted)' }}>
        {label}
      </span>
      {headerAction && <div className='absolute right-3 top-3'>{headerAction}</div>}
      <span className='text-[clamp(15px,4.7vw,24px)] tracking-tight font-medium leading-tight break-words' style={{ color: 'inherit' }}>
        {value}
      </span>
      {helperText && (
        <span className='text-xs' style={{ color: 'var(--muted)' }}>
          {helperText}
        </span>
      )}
    </div>
  )
}
