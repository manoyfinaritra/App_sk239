// ============================================================
// siteMapper.js
// Associe chaque alarme à son site officiel, calcule AlarmInfo
// et HandleRemark.
// ============================================================

import { buildAlarmInfo, buildHandleRemark } from './alarmFormatter'

export function cleanFilename(name) {
  return (name || 'SITE_INCONNU')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

export function isValidAccount(acct) {
  if (acct === null || acct === undefined) return false
  const raw = String(acct).trim()
  if (!/^\d+$/.test(raw)) return false
  const withoutLeadingZeros = raw.replace(/^0+/, '')
  return withoutLeadingZeros.startsWith('3')
}

export function hasSiteName(site) {
  if (!site) return false
  const nom = (site.nom || '').trim()
  if (!nom) return false
  if (/synchronic/i.test(nom)) return false
  return true
}

export function findSiteForAlarm(alarm, sites) {
  if (!alarm) return null

  const byPhone = sites.find(
    (s) => s.numeros && alarm.callno && s.numeros.trim() === alarm.callno.trim()
  )
  if (byPhone) return byPhone

  const rawName = (alarm.siteName || '').trim()
  const byExactName = sites.find(
    (s) => (s.nom || '').trim().toUpperCase() === rawName.toUpperCase()
  )
  if (byExactName) return byExactName

  const normalize = (t) =>
    (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
           .replace(/\s+/g, ' ').trim().toUpperCase()

  const byFuzzyName = sites.find(
    (s) => normalize(s.nom) === normalize(rawName)
  )
  if (byFuzzyName) return byFuzzyName

  return {
    acct: alarm.acct,
    nom: rawName || '',
    numeros: alarm.callno,
    da: '', sa: '', ccl: '',
    _inconnu: true,
  }
}

/**
 * Regroupe les alarmes par site, en gardant l'ordre de `sites`
 * (pour reproduire l'ordre du rapport physique).
 */
export function groupAlarmsBySite(alarms, sites) {
  const groups = {}
  const order  = []

  alarms.forEach((alarm) => {
    if (!isValidAccount(alarm.acct)) return
    if (/synchronic/i.test(alarm.alarmInfoRaw || '')) return
    if (/synchronic/i.test(alarm.siteName || '')) return

    const site = findSiteForAlarm(alarm, sites)
    if (!hasSiteName(site)) return

    const siteName = cleanFilename(site.nom)
    if (!groups[siteName]) {
      groups[siteName] = []
      order.push(siteName)
    }

    const alarmInfoFull = buildAlarmInfo(alarm.detector, site)
    const handleRemark  = buildHandleRemark(alarm.detector)

    groups[siteName].push({
      ...alarm,
      _site: site,
      alarmInfoFull,
      handleRemark,
    })
  })

  return { groups, order }
}

export function groupAlarmsBySiteWithStats(alarms, sites) {
  const groups = {}
  const order  = []
  let badAccount = 0
  let noSiteName = 0
  let synchronic = 0

  alarms.forEach((alarm) => {
    if (/synchronic/i.test(alarm.alarmInfoRaw || '')) { synchronic++; return }
    if (/synchronic/i.test(alarm.siteName || ''))     { synchronic++; return }

    if (!isValidAccount(alarm.acct)) {
      badAccount++
      return
    }

    const site = findSiteForAlarm(alarm, sites)
    if (!hasSiteName(site)) {
      noSiteName++
      return
    }

    const siteName = cleanFilename(site.nom)
    if (!groups[siteName]) {
      groups[siteName] = []
      order.push(siteName)
    }

    const alarmInfoFull = buildAlarmInfo(alarm.detector, site)
    const handleRemark  = buildHandleRemark(alarm.detector)

    groups[siteName].push({
      ...alarm,
      _site: site,
      alarmInfoFull,
      handleRemark,
    })
  })

  return { groups, order, stats: { badAccount, noSiteName, synchronic } }
}