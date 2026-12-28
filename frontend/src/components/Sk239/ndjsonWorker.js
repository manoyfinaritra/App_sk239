// ============================================================
// ndjsonWorker.js
// Web Worker : parse un fichier NDJSON en arrière-plan.
//
// Messages reçus (main → worker) :
//   { type: 'parse', content: string }
//   { type: 'cancel' }
//
// Messages envoyés (worker → main) :
//   { type: 'progress', percent, message, current, total }
//   { type: 'done', alarms, ignored, errors, totalLines, elapsed }
//   { type: 'error', message }
//   { type: 'cancelled' }
// ============================================================

// Drapeau d'annulation
let cancelled = false

// --- Parsing du body d'un SMS ------------------------------
function parseAlarmBody(body) {
  if (typeof body !== 'string') return null
  if (body.indexOf('Acct:') === -1) return null

  const acctMatch  = body.match(/Acct:\s*([^\r\n]+)/i)
  const zoneMatch  = body.match(/Zone:\s*([^\r\n]+)/i)
  const eventMatch = body.match(/Event:\s*([^\r\n]+)/i)

  if (!acctMatch || !zoneMatch || !eventMatch) return null

  const zoneRaw   = zoneMatch[1].trim()
  const zoneParts = zoneRaw.split(/\s+/)

  const rawDet   = zoneParts[0] || ''
  const detector = /^[0-9]+$/.test(rawDet) ? rawDet : rawDet.toUpperCase()
  const zoneCode = zoneParts[1] || ''

  return {
    acct:     acctMatch[1].trim(),
    detector,
    zoneCode,
    event:    eventMatch[1].trim(),
  }
}

// --- Filtre synchronic -------------------------------------
function isSynchronicSms(sms) {
  if (!sms) return false
  const fields = [
    sms.address,
    sms.__display_name,
    sms.body,
    sms.creator,
    sms.thread_id,
  ]
  for (const v of fields) {
    if (typeof v === 'string' && v.toLowerCase().includes('synchronic')) {
      return true
    }
  }
  return false
}

// --- Format date -------------------------------------------
function formatAlarmTimeFromDate(dateObj) {
  const yyyy = dateObj.getFullYear()
  const mm   = String(dateObj.getMonth() + 1).padStart(2, '0')
  const dd   = String(dateObj.getDate()).padStart(2, '0')
  const hh   = String(dateObj.getHours()).padStart(2, '0')
  const mi   = String(dateObj.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

// --- Parsing d'une ligne de SMS ----------------------------
function parseSmsLine(sms) {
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
    dateObj:       dateObj.toISOString(),
    siteName:      sms.__display_name || '',
  }
}

// ============================================================
// Écoute des messages
// ============================================================
self.onmessage = (event) => {
  const msg = event.data

  // --- Annulation ------------------------------------------
  if (msg?.type === 'cancel') {
    cancelled = true
    return
  }

  // --- Parsing ---------------------------------------------
  if (msg?.type === 'parse') {
    cancelled = false
    const t0 = performance.now()

    const content = msg.content || ''
    const lines = content.split(/\r?\n/)
    const totalLines = lines.length

    self.postMessage({
      type: 'progress',
      percent: 30,
      message: `${totalLines} ligne(s) à analyser…`,
      current: 0,
      total: totalLines,
    })

    const alarms  = []
    const ignored = []
    const errors  = []

    const BATCH_SIZE = 5000
    let lastPercent = 30

    // Boucle de parsing
    for (let i = 0; i < totalLines; i++) {
      if (cancelled) {
        self.postMessage({ type: 'cancelled' })
        return
      }

      const line = lines[i].trim()
      if (!line) continue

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

      // Progression toutes les 5 000 lignes
      if (i % BATCH_SIZE === 0 || i === totalLines - 1) {
        const percent = 30 + Math.round(((i + 1) / totalLines) * 60)
        if (percent - lastPercent >= 10 || i === totalLines - 1) {
          lastPercent = percent
          self.postMessage({
            type: 'progress',
            percent,
            message: `Analyse… (${i + 1} / ${totalLines})`,
            current: i + 1,
            total: totalLines,
          })
        }
      }
    }

    self.postMessage({
      type: 'progress',
      percent: 95,
      message: 'Tri des alarmes…',
      current: totalLines,
      total: totalLines,
    })

    alarms.sort((a, b) => b.timestamp - a.timestamp)

    const elapsed = Math.round(performance.now() - t0)

    self.postMessage({
      type: 'progress',
      percent: 100,
      message: `Terminé ✅ (${elapsed} ms)`,
      current: totalLines,
      total: totalLines,
    })

    // On renvoie les résultats (dateObj sera re-hydraté côté main)
    self.postMessage({
      type: 'done',
      alarms,
      ignored,
      errors,
      totalLines,
      elapsed,
    })
  }
}