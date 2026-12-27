// ============================================================
// alarmFormatter.js
// Construit AlarmInfo et HandleRemark.
//
// ⭐ RECTIFICATION : on ajoute " (SMS)" à la fin de TOUS les
//    AlarmInfo (chiffres ET lettres).
//
// Exemples :
//   "01" → "DETECTEUR D'OUVERTURE (SMS)"
//   "1"  → "DETECTEUR D'OUVERTURE (SMS)"
//   "2"  → "DETECTEUR DE MOUVEMENT (SMS)"
//   "7"  → "BOUTON DE PANIQUE (SMS)"
//   "8"  → "BRISE GLACE (SMS)"
//   "c3" → "Mme LINA DISARM ZONE COFFRE (SMS)"
//   "b4" → "Mme ANNIE ARM ZONE PR (SMS)"
// ============================================================

const ZONES = {
  '1': 'PR',
  '2': 'GAB',
  '3': 'COFFRE',
  '4': 'PR',
  '5': 'GAB',
  '6': 'COFFRE',
  '7': 'PR',
  '8': 'GAB',
}

const RESPONSABLE_KEY = {
  '1': 'da',  '2': 'da',  '3': 'da',
  '4': 'sa',  '5': 'sa',  '6': 'sa',
  '7': 'ccl', '8': 'ccl',
}

const DIGIT_LABELS = {
  '1': "DETECTEUR D'OUVERTURE",
  '2': 'DETECTEUR DE MOUVEMENT',
  '3': 'DETECTEUR DE MOUVEMENT',
  '4': 'DETECTEUR DE MOUVEMENT',
  '5': 'DETECTEUR DE MOUVEMENT',
  '6': 'DETECTEUR DE MOUVEMENT',
  '7': 'BOUTON DE PANIQUE',
  '8': 'BRISE GLACE',
}

function normalizeDetector(detector) {
  let det = (detector || '').trim().toUpperCase()
  if (/^\d+$/.test(det)) {
    det = det.replace(/^0+/, '') || '0'
  }
  return det
}

export function isDigitDetector(detector) {
  const det = normalizeDetector(detector)
  return /^[1-8]$/.test(det)
}

export function buildAlarmInfo(detector, site) {
  const det = normalizeDetector(detector)
  if (!det) return '(SMS)'

  // ⭐ Cas 1 : chiffre seul (1..8) → label + " (SMS)"
  if (/^[1-8]$/.test(det)) {
    return `${DIGIT_LABELS[det]} (SMS)`
  }

  // ⭐ Cas 2 : lettre + chiffre (C1..C8, B1..B8)
  if (det.length >= 2) {
    const firstChar  = det[0]
    const secondChar = det[1]

    let action = ''
    if (firstChar === 'C') action = 'DISARM ZONE'
    else if (firstChar === 'B') action = 'ARM ZONE'
    else return '(SMS)'

    const zone = ZONES[secondChar] || ''
    const key  = RESPONSABLE_KEY[secondChar]
    const responsable = key && site ? (site[key] || '').trim() : ''

    const parts = []
    if (responsable) parts.push(responsable)
    parts.push(action)
    if (zone) parts.push(zone)
    // ⭐ Ajout du suffixe " (SMS)"
    parts.push('(SMS)')

    return parts.join(' ').replace(/\s+/g, ' ').trim()
  }

  return '(SMS)'
}

export function buildHandleRemark(detector) {
  return isDigitDetector(detector) ? 'Negative Alarm' : ''
}