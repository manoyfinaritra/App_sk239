// ============================================================
// ndjsonParser.js
// Fonctions utilitaires + wrapper pour le Web Worker.
//
// ⭐ parseNdjsonWithProgress(...) utilise désormais un Web Worker
//    pour ne PAS bloquer l'interface.
// ============================================================

// --- Filtre synchronic (utile côté main aussi) -------------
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

export function parseAlarmBody(body) {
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

// ============================================================
// ⭐ PARSE VIA WEB WORKER (ne bloque plus l'UI)
// ============================================================
//
// @param {string}   content       - Le fichier entier
// @param {function} onProgress    - { percent, message, current, total }
// @param {function} shouldCancel  - Retourne true pour annuler
//
export function parseNdjsonWithProgress(content, onProgress, shouldCancel) {
  return new Promise((resolve, reject) => {
    // Création du Worker via Vite (URL module)
    const worker = new Worker(new URL('./ndjsonWorker.js', import.meta.url), {
      type: 'module',
    })

    let cancelled = false

    // --- Messages du Worker ---------------------------------
    worker.onmessage = (event) => {
      const msg = event.data

      if (msg.type === 'progress') {
        onProgress?.({
          percent: msg.percent,
          message: msg.message,
          current: msg.current,
          total:   msg.total,
        })
        return
      }

      if (msg.type === 'done') {
        // ⭐ On re-hydrate les dates côté main (Date object)
        const alarms = msg.alarms.map((a) => ({
          ...a,
          dateObj: a.dateObj ? new Date(a.dateObj) : null,
        }))

        worker.terminate()
        resolve({
          alarms,
          ignored:    msg.ignored,
          errors:     msg.errors,
          totalLines: msg.totalLines,
        })
        return
      }

      if (msg.type === 'cancelled') {
        worker.terminate()
        reject(new Error('Import annulé par l’utilisateur'))
        return
      }

      if (msg.type === 'error') {
        worker.terminate()
        reject(new Error(msg.message))
        return
      }
    }

    worker.onerror = (err) => {
      worker.terminate()
      reject(new Error(err.message || 'Erreur dans le Worker'))
    }

    // --- Surveillance d'annulation --------------------------
    // On poll (toutes les 200 ms) le flag shouldCancel et on envoie "cancel"
    const cancelTimer = setInterval(() => {
      if (shouldCancel?.() && !cancelled) {
        cancelled = true
        worker.postMessage({ type: 'cancel' })
        clearInterval(cancelTimer)
      }
    }, 200)

    // Nettoyage si done/error
    const cleanup = () => clearInterval(cancelTimer)
    const originalResolve = resolve
    const originalReject  = reject
    resolve = (v) => { cleanup(); originalResolve(v) }
    reject  = (e) => { cleanup(); originalReject(e) }

    // --- On lance le parsing --------------------------------
    worker.postMessage({ type: 'parse', content })
  })
}

// ============================================================
// Filtrage / options (inchangés)
// ============================================================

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