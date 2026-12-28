import { eventDate } from './synchronic/dates.js'
import { sites as synchronicSites } from './synchronic/parser.js'
import { sk239Signal } from './sk239Codes.js'

export const openingLimit = 6 * 60
export const closingLimit = 21 * 60 + 30
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toUpperCase()

export function scheduleTimestamp(value) {
  const date = eventDate(String(value ?? ''))
  const time = String(value ?? '').match(/[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (!date || !time || +time[1] > 23 || +time[2] > 59 || +(time[3] || 0) > 59) return null
  return { date, time: `${time[1]}:${time[2]}:${time[3] || '00'}`, minute: +time[1] * 60 + +time[2], second: +time[1] * 3600 + +time[2] * 60 + +(time[3] || 0) }
}

export function scheduleEvents(events, source, { mainDoorOnly = false } = {}) {
  const recognized = [], invalidEvents = []
  let ignored = 0, invalid = 0
  for (const event of events) {
    let kind = null, site, rawTime, role = '', code = '', operator = '', group = '', zone = ''
    if (source === 'sk239') {
      site = String(event.site ?? '').trim()
      if (!site || /\bGAB\b/.test(normalize(site))) { ignored++; continue }
      const signal = sk239Signal(event.detector, site)
      if (signal) {
        if (mainDoorOnly && signal.zone !== 'Porte principale') { ignored++; continue }
        ;({ kind, role, code, zone } = signal)
      }
      rawTime = event.alarm_time ?? event.alarmTime
    } else {
      const known = synchronicSites.find(s => s.code === String(event.site ?? '').trim())
      if (!known) { ignored++; continue }
      site = known.nom
      const label = normalize(event.evenement)
      // App/Dis alarme = apparition/disparition d'une alarme, pas armement/désarmement.
      const transition = label.match(/^(?:INFO\.?\s+DE\s+)?MISE EN (ARRET|MARCHE)\b/)
      if (transition) kind = transition[1] === 'ARRET' ? 'opening' : 'closing'
      group = label.match(/GROUPE\s+"([^"]+)"/)?.[1] || ''
      operator = String(event.utilisateur ?? '').trim()
      rawTime = event.date
    }
    if (!kind) { ignored++; continue }
    const timestamp = scheduleTimestamp(rawTime)
    if (!timestamp) { invalid++; invalidEvents.push({ key: normalize(site), date: eventDate(String(rawTime ?? '')) }); continue }
    recognized.push({ site, key: normalize(site), kind, role, code, zone, operator, group, ...timestamp })
  }
  return { recognized, ignored, invalid, invalidEvents }
}

export function analyzeSchedules(events, configuredSites, date, source = 'sk239') {
  const parsed = scheduleEvents(events, source, { mainDoorOnly: true })
  const groups = new Map()
  const add = name => {
    const key = normalize(name)
    if (key && !groups.has(key)) groups.set(key, { site: name.trim(), openings: [], closings: [] })
  }
  if (source === 'synchronic') synchronicSites.forEach(s => add(s.nom))
  else configuredSites.filter(s => !/\bGAB\b/.test(normalize(s.nom))).forEach(s => add(s.nom))
  parsed.recognized.filter(event => event.date === date).forEach(event => {
    add(event.site)
    groups.get(event.key)[event.kind === 'opening' ? 'openings' : 'closings'].push(event)
  })
  const rows = [...groups.values()].map(group => {
    const openings = [...group.openings].sort((a, b) => a.second - b.second)
    const closings = [...group.closings].sort((a, b) => a.second - b.second)
    // Comparaison à la seconde : aucune tolérance implicite après 21:30:00.
    const early = openings.filter(event => event.second < openingLimit * 60)
    const late = closings.filter(event => event.second > closingLimit * 60)
    const siteConfig = configuredSites.find(s => normalize(s.nom) === normalize(group.site))
    const responsible = event => {
      if (!event) return ''
      if (source === 'sk239') return [event.code, event.role, siteConfig?.[event.role.toLowerCase()]].filter(Boolean).join(' · ')
      return [event.operator, event.group].filter(Boolean).join(' · ')
    }
    const reasons = []
    if (early.length) reasons.push(`Ouverture avant 06:00 : ${early.map(e => `${e.time}${responsible(e) ? ` (${responsible(e)})` : ''}`).join(', ')}`)
    if (late.length) reasons.push(`Fermeture après 21:30 : ${late.map(e => `${e.time}${responsible(e) ? ` (${responsible(e)})` : ''}`).join(', ')}`)
    if (!openings.length) reasons.push('Ouverture non observée')
    if (!closings.length) reasons.push('Fermeture non observée')
    const invalidForSite = parsed.invalidEvents.some(event => event.key === normalize(group.site) && (!event.date || event.date === date))
    if (invalidForSite) reasons.push('Événement d’ouverture/fermeture sans date ou heure exploitable')
    const incomplete = invalidForSite || !openings.length || !closings.length || openings.at(-1).second > closings.at(-1).second
    if (openings.length && closings.length && openings.at(-1).second > closings.at(-1).second) reasons.push('Aucune fermeture observée après la dernière ouverture')
    return { site: group.site, opening: openings[0]?.time || '—', closing: closings.at(-1)?.time || '—', openingBy: responsible(openings[0]), closingBy: responsible(closings.at(-1)), count: openings.length + closings.length, early, late, status: early.length || late.length ? 'anomaly' : incomplete ? 'incomplete' : 'compliant', reasons }
  }).sort((a, b) => a.site.localeCompare(b.site, 'fr'))
  return { ...parsed, rows, date }
}
