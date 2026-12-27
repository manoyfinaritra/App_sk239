// ============================================================
// excelExport.js
// Utilise ExcelJS pour écrire réellement la zone d'impression
// (printArea), l'orientation paysage, fitToWidth = 1, etc.
//
// Deux exports :
//   1. buildSk239ExcelBlob(...)  → Rapport physique (1 fichier, 1 feuille "sk239")
//   2. buildSiteExcelBlob(...)   → 1 fichier par site (pour le ZIP)
// ============================================================

import ExcelJS from 'exceljs'
import { groupAlarmsBySiteWithStats } from './siteMapper'

// --- Couleurs -----------------------------------------------

const COLOR_TITLE_BG   = 'FF1E3A5F'
const COLOR_HEADER_BG  = 'FFDBEAFE'
const COLOR_HEADER_TXT = 'FF1E3A5F'
const COLOR_BLACK      = 'FF000000'
const COLOR_WHITE      = 'FFFFFFFF'

// --- Helpers -----------------------------------------------

export function toIsoDate(value) {
  if (!value) return ''
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const s = String(value).trim()
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  return ''
}

export function resolveExportDate(filters, alarms) {
  const from = toIsoDate(filters?.dateFrom)
  if (from) return from

  const to = toIsoDate(filters?.dateTo)
  if (to) return to

  if (alarms && alarms.length > 0) {
    const firstTs = Math.min(...alarms.map((a) => a.timestamp))
    const firstDate = new Date(firstTs)
    if (!isNaN(firstDate.getTime())) {
      return firstDate.toISOString().slice(0, 10)
    }
  }

  return new Date().toISOString().slice(0, 10)
}

function sortByAlarmTime(alarms) {
  return [...alarms].sort((a, b) => {
    const ta = a.alarmTime || ''
    const tb = b.alarmTime || ''
    return ta.localeCompare(tb)
  })
}

export function buildReportFileName(isoDate) {
  const [yyyy, mm, dd] = isoDate.split('-')
  const months = [
    'JANVIER', 'FEVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN',
    'JUILLET', 'AOUT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DECEMBRE',
  ]
  const monthName = months[Number(mm) - 1] || mm
  return `${Number(dd)} ${monthName} ${yyyy}.xlsx`
}

export function buildSiteFileName(siteName, isoDate) {
  return `${siteName} ${isoDate}.xlsx`
}

// --- Styles ExcelJS ----------------------------------------

function applyBorder(cell) {
  cell.border = {
    top:    { style: 'thin', color: { argb: COLOR_BLACK } },
    bottom: { style: 'thin', color: { argb: COLOR_BLACK } },
    left:   { style: 'thin', color: { argb: COLOR_BLACK } },
    right:  { style: 'thin', color: { argb: COLOR_BLACK } },
  }
}

function styleTitle(cell) {
  cell.font      = { bold: true, size: 13, color: { argb: COLOR_WHITE } }
  cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TITLE_BG } }
  cell.alignment = { horizontal: 'center', vertical: 'middle' }
  applyBorder(cell)
}

function styleHeader(cell) {
  cell.font      = { bold: true, size: 11, color: { argb: COLOR_HEADER_TXT } }
  cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_HEADER_BG } }
  cell.alignment = { horizontal: 'center', vertical: 'middle' }
  applyBorder(cell)
}

function styleData(cell) {
  cell.font      = { size: 10, color: { argb: COLOR_BLACK } }
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  applyBorder(cell)
}

function styleSignature(cell) {
  cell.font      = { bold: true, size: 11, color: { argb: COLOR_BLACK } }
  cell.alignment = { horizontal: 'center', vertical: 'middle' }
}

// --- Application de la mise en page (print area, paysage) --

function applyPageSetup(worksheet, lastRow) {
  // ⭐ ZONE D'IMPRESSION : A1:F<dernière ligne>
  worksheet.pageSetup.printArea = `A1:F${lastRow}`

  // ⭐ MISE EN PAGE
  worksheet.pageSetup.paperSize    = 9         // A4
  worksheet.pageSetup.orientation  = 'landscape'
  worksheet.pageSetup.fitToPage    = true
  worksheet.pageSetup.fitToWidth   = 1         // 1 page de large
  worksheet.pageSetup.fitToHeight  = 0         // hauteur auto (plusieurs pages possibles)

  // ⭐ MARGES réduites
  worksheet.pageSetup.margins = {
    left:   0.3,
    right:  0.3,
    top:    0.4,
    bottom: 0.4,
    header: 0.2,
    footer: 0.2,
  }

  // ⭐ Centrage horizontal
  worksheet.pageSetup.horizontalCentered = true
  worksheet.pageSetup.verticalCentered   = false
}

// ============================================================
// 1. EXPORT RAPPORT PHYSIQUE (1 fichier, 1 feuille "sk239")
// ============================================================

export async function buildSk239ExcelBlob(alarms, sites, isoDate) {
  const { groups, order } = groupAlarmsBySiteWithStats(alarms, sites)

  // --- Création du classeur -------------------------------
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('sk239')

  // --- Largeurs colonnes ----------------------------------
  ws.columns = [
    { width: 8  },   // A - Acct
    { width: 16 },   // B - CallNO
    { width: 10 },   // C - Detector
    { width: 36 },   // D - AlarmInfo
    { width: 18 },   // E - AlarmTime
    { width: 18 },   // F - HandleRemark
  ]

  let currentRow = 1

  // --- Pour chaque site (dans l'ordre) --------------------
  order.forEach((siteName, idx) => {
    const siteAlarms = sortByAlarmTime(groups[siteName])

    // 1. Titre fusionné
    const titleRow = ws.getRow(currentRow)
    titleRow.height = 26
    titleRow.getCell(1).value = `RAPPORT CTM — ${siteName} — ${isoDate}`
    titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
    for (let c = 1; c <= 6; c++) styleTitle(titleRow.getCell(c))
    ws.mergeCells(currentRow, 1, currentRow, 6)
    currentRow++

    // 2. En-têtes
    const headerRow = ws.getRow(currentRow)
    headerRow.height = 20
    const headers = ['Acct', 'CallNO', 'Detector', 'AlarmInfo', 'AlarmTime', 'HandleRemark']
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1)
      cell.value = h
      styleHeader(cell)
    })
    currentRow++

    // 3. Données
    siteAlarms.forEach((a) => {
      const dataRow = ws.getRow(currentRow)
      dataRow.height = 18
      const values = [
        a.acct,
        a.callno,
        a.detector,
        a.alarmInfoFull || '',
        a.alarmTime,
        a.handleRemark || '',
      ]
      values.forEach((v, i) => {
        const cell = dataRow.getCell(i + 1)
        cell.value = v
        styleData(cell)
      })
      currentRow++
    })

    // 4. Ligne vide de séparation (sauf après le dernier)
    if (idx < order.length - 1) {
      currentRow++
    }
  })

  // 5. Deux lignes vides avant la signature
  currentRow++
  currentRow++

  // 6. Ligne de signature
  const sigRow = ws.getRow(currentRow)
  sigRow.height = 18
  const sigValues = ['CTM', '', 'Admin Tech', '', 'Adj Resp Tech', 'Direction']
  sigValues.forEach((v, i) => {
    const cell = sigRow.getCell(i + 1)
    cell.value = v
    if (i === 0 || i === 2 || i === 4 || i === 5) styleSignature(cell)
  })

  const lastRow = currentRow

  // --- ⭐ Zone d'impression + mise en page ----------------
  applyPageSetup(ws, lastRow)

  // --- Génération du Blob ---------------------------------
  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

// ============================================================
// 2. EXPORT PAR SITE (utilisé dans le ZIP)
// ============================================================

export async function buildSiteExcelBlob(alarms, siteName, isoDate) {
  const sortedAlarms = sortByAlarmTime(alarms)

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('sk239')

  ws.columns = [
    { width: 8  },
    { width: 16 },
    { width: 10 },
    { width: 36 },
    { width: 18 },
    { width: 18 },
  ]

  // 1. Titre fusionné
  const titleRow = ws.getRow(1)
  titleRow.height = 26
  titleRow.getCell(1).value = `RAPPORT CTM — ${siteName} — ${isoDate}`
  for (let c = 1; c <= 6; c++) styleTitle(titleRow.getCell(c))
  ws.mergeCells(1, 1, 1, 6)

  // 2. En-têtes
  const headerRow = ws.getRow(2)
  headerRow.height = 20
  const headers = ['Acct', 'CallNO', 'Detector', 'AlarmInfo', 'AlarmTime', 'HandleRemark']
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = h
    styleHeader(cell)
  })

  // 3. Données
  let currentRow = 3
  sortedAlarms.forEach((a) => {
    const dataRow = ws.getRow(currentRow)
    dataRow.height = 18
    const values = [
      a.acct,
      a.callno,
      a.detector,
      a.alarmInfoFull || '',
      a.alarmTime,
      a.handleRemark || '',
    ]
    values.forEach((v, i) => {
      const cell = dataRow.getCell(i + 1)
      cell.value = v
      styleData(cell)
    })
    currentRow++
  })

  const lastRow = currentRow - 1

  // --- ⭐ Zone d'impression + mise en page ----------------
  applyPageSetup(ws, lastRow)

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}