// ============================================================
// ndjsonParser.js
// Parse un fichier NDJSON de SMS Android.
// ============================================================

function isSynchronicSms(sms) {
  if (!sms) return false
  const fields = [
    sms.address,
    sms.__display_name,
    sms.body,
    sms.creator,
    sms.thread_id,
  ]
  return fields.some((v) =>
    typeof v === 'string' && /synchronic/i.test(v)
  )
}

export function parseAlarmBody(body) {
  if (typeof body !== 'string') return null

  const acctMatch  = body.match(/Acct:\s*([^\r\n]+)/i)
  const zoneMatch  = body.match(/Zone:\s*([^\r\n]+)/i)
  const eventMatch = body.match(/Event:\s*([^\r\n]+)/i)

  if (!acctMatch || !zoneMatch || !eventMatch) return null

  const zoneRaw   = zoneMatch[1].trim()
  const zoneParts = zoneRaw.split(/\s+/)

  // Detector : on garde la casse d'origine mais majuscule pour C/B,
  // et tel quel pour les chiffres.
  const rawDet    = zoneParts[0] || ''
  const detector  = /^[0-9]+$/.test(rawDet) ? rawDet : rawDet.toUpperCase()
  const zoneCode  = zoneParts[1] || ''

  return {
    acct:     acctMatch[1].trim(),
    detector,
    zoneCode,
    event:    eventMatch[1].trim(),
  }
}

function formatAlarmTimeFromDate(dateObj) {
  const yyyy = dateObj.getFullYear()
  const mm   = String(dateObj.getMonth() + 1).padStart(2, '0')
  const dd   = String(dateObj.getDate()).padStart(2, '0')
  const hh   = String(dateObj.getHours()).padStart(2, '0')
  const mi   = String(dateObj.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

export function parseSmsLine(sms) {
  if (!sms || typeof sms !== 'object') return null

  if (isSynchronicSms(sms)) return null

  const parsed = parseAlarmBody(sms.body)
  if (!parsed) return null

  const dateObj = new Date(Number(sms.date))
  if (isNaN(dateObj.getTime())) return null

  return {
    dbId:          sms._id,
    acct:          parsed.acct,
    callno:        sms.address || '',
    detector:      parsed.detector,
    zoneCode:      parsed.zoneCode,
    alarmInfoRaw:  parsed.event,
    alarmTime:     formatAlarmTimeFromDate(dateObj),
    timestamp:     dateObj.getTime(),
    dateObj,
    siteName:      sms.__display_name || '',
  }
}

export async function parseNdjsonWithProgress(content, onProgress, shouldCancel) {
  onProgress?.({ percent: 0, message: 'Lecture du fichier…', current: 0, total: 0 })

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const totalLines = lines.length
  onProgress?.({ percent: 30, message: `${totalLines} ligne(s) à analyser…`, current: 0, total: totalLines })

  const alarms  = []
  const ignored = []
  const errors  = []

  const BATCH_SIZE = 100

  for (let i = 0; i < totalLines; i++) {
    if (shouldCancel?.()) {
      throw new Error('Import annulé par l’utilisateur')
    }

    const line = lines[i]

    try {
      const sms   = JSON.parse(line)
      const alarm = parseSmsLine(sms)

      if (alarm) {
        alarms.push(alarm)
      } else {
        ignored.push({ line: i + 1, address: sms.address || '?' })
      }
    } catch {
      errors.push({ line: i + 1, reason: 'JSON invalide' })
    }

    if (i % BATCH_SIZE === 0 || i === totalLines - 1) {
      const percent = 30 + Math.round(((i + 1) / totalLines) * 60)
      onProgress?.({
        percent,
        message: `Analyse des lignes… (${i + 1} / ${totalLines})`,
        current: i + 1,
        total: totalLines,
      })
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  onProgress?.({ percent: 95, message: 'Tri des alarmes…', current: totalLines, total: totalLines })
  await new Promise((resolve) => setTimeout(resolve, 0))

  alarms.sort((a, b) => b.timestamp - a.timestamp)

  onProgress?.({ percent: 100, message: 'Terminé ✅', current: totalLines, total: totalLines })

  return { alarms, ignored, errors, totalLines }
}

export function filterAlarms(alarms, filters) {
  const { dateFrom, dateTo, eventType, site } = filters

  const fromTs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null
  const toTs   = dateTo   ? new Date(dateTo).setHours(23, 59, 59, 999) : null

  return alarms.filter((a) => {
    if (fromTs !== null && a.timestamp < fromTs) return false
    if (toTs   !== null && a.timestamp > toTs)   return false
    if (eventType && eventType !== 'all' && a.alarmInfoRaw !== eventType) return false
    if (site && site !== 'all' && a.siteName !== site) return false
    return true
  })
}

export function getFilterOptions(alarms) {
  const events = [...new Set(alarms.map((a) => a.alarmInfoRaw).filter(Boolean))]
  const sites  = [...new Set(alarms.map((a) => a.siteName).filter(Boolean))]
  return { events, sites }
}