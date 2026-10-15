import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { filterEvents, sites } from './parser.js'
import { period } from './dates.js'
import { configureClientSheet, styleReportRow, styleValidation } from '../reportStyles.js'

export const headers = ['Date heure', 'Interface', 'Utilisateur', 'Evènement']
const widths = [22, 24, 35, 65]
export const reportName = (site, events) => `BRED BANQUE ${site.nom.toUpperCase()} ${period(events)}`
function workbook() {
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('synchronic')
  sheet.columns = widths.map(width => ({ width }))
  return { book, sheet }
}
function section(sheet, site, events, dateEvents = events) {
  const title = sheet.addRow([`HISTORIQUE UG ${reportName(site, dateEvents)}`])
  sheet.mergeCells(title.number, 1, title.number, 4)
  styleReportRow(title, widths, { title: true })
  styleReportRow(sheet.addRow(headers), widths, { header: true })
  events.forEach(event => {
    const row = sheet.addRow([event.date, event.interface, event.utilisateur, event.evenement])
    styleReportRow(row, widths)
  })
}
export function individualWorkbook(site, events) {
  if (!events.length) throw new Error('Aucun événement pour ce site.')
  const { book, sheet } = workbook()
  section(sheet, site, events)
  configureClientSheet(sheet, widths)
  return book
}
export function groupedWorkbook(events) {
  const known = events.filter(event => sites.some(site => site.code === event.site.trim()))
  if (!known.length) throw new Error('Aucun événement pour les six sites configurés.')
  const { book, sheet } = workbook()
  let count = 0
  sites.forEach(site => {
    const rows = filterEvents(events, site.code)
    if (count++) {
      // Chaque site commence sur une nouvelle page, sans titre isolé en bas de page.
      sheet.lastRow.addPageBreak()
      sheet.addRow([]).height = 10
    }
    section(sheet, site, rows, rows.length ? rows : known)
  })
  sheet.addRow([]).height = 30
  const signatures = sheet.addRow(['CTM', 'Admin Tech', 'Adj Resp Tech', 'Direction'])
  styleValidation(signatures, 4)
  configureClientSheet(sheet, widths, { titleRows: null })
  return book
}
export async function zipReports(events) {
  const zip = new JSZip()
  let count = 0
  for (const site of sites) {
    const rows = filterEvents(events, site.code)
    if (!rows.length) continue
    zip.file(`${reportName(site, rows)}.xlsx`, await individualWorkbook(site, rows).xlsx.writeBuffer())
    count++
  }
  if (!count) throw new Error('Aucun événement pour les six sites configurés.')
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
