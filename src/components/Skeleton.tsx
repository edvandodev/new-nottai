import React from 'react'

export function Skeleton({compact=false}:{compact?:boolean}) {
  return <div role="status" aria-label="Carregando dados" className={compact?'loading-shape compact':'loading-shape'}>
    {!compact && <div className="loading-title"/>}
    <div className="loading-panel"/>
    {Array.from({length:compact?2:5},(_,i)=><div className="loading-row" key={i}><i/><span/><b/></div>)}
  </div>
}
