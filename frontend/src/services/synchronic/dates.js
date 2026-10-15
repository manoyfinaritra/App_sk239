export function eventDate(value) {
  const french = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/)
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s]|$)/)
  const parts = french ? [french[3], french[2], french[1]] : iso?.slice(1)
  if (!parts) return null
  const key = parts.join('-')
  const date = new Date(`${key}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key ? null : key
}
export function period(events) {
  const dates = [...new Set(events.map(event => eventDate(event.date)).filter(Boolean))].sort()
  return dates.length ? (dates[0] === dates.at(-1) ? dates[0] : `${dates[0]} au ${dates.at(-1)}`) : 'Dates non reconnues'
}
