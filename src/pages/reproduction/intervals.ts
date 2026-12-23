// Count calendar days so changes in local time do not shift the result.
function calendarDay(value: string) {
  const date = new Date(value.length === 10 ? value+'T12:00:00' : value)
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000
}

export function calvingIntervals(events: {date:string}[]) {
  const days = Array.from(new Set(events.map(e=>calendarDay(e.date)).filter(Number.isFinite)))
    .sort((a,b)=>b-a)
  const gaps = days.slice(1).map((day,i)=>days[i]-day)
  const byDay = new Map(days.map((day,i)=>[day,gaps[i]]))
  return {
    latest:gaps[0],
    average:gaps.length ? Math.round((days[0]-days[days.length-1])/gaps.length) : null,
    previous:(date:string)=>byDay.get(calendarDay(date))
  }
}
