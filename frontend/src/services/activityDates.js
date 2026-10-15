export const activityTimezone = 'Indian/Antananarivo'
export function activityDateTime(value) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: activityTimezone, dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value))
}
export function activityLocalInput(value) {
  // Madagascar : UTC+3 toute l'année. Ne dépend pas du fuseau du navigateur.
  return new Date(new Date(value).getTime() + 3 * 3600000).toISOString().slice(0, 19)
}
export function activityInputISO(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) throw new Error('Date et heure requises.')
  const normalized = value.length === 16 ? `${value}:00` : value
  const date = new Date(`${normalized}+03:00`)
  if (!Number.isFinite(date.getTime()) || activityLocalInput(date) !== normalized) throw new Error('Date ou heure invalide.')
  return date.toISOString().replace('.000Z', 'Z')
}
