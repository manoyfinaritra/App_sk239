import { test } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { decodeTXT, parseTXT, sites, filterEvents } from '../src/services/synchronic/parser.js'
import { period, eventDate } from '../src/services/synchronic/dates.js'
import { individualWorkbook, groupedWorkbook, zipReports, headers } from '../src/services/synchronic/excel.js'
import { configureClientSheet, styleReportRow, reportRowHeight } from '../src/services/reportStyles.js'

const header = 'Date heure\tUnité de gestion locale\tInterface\tUtilisateur\tIdentifiant\tMatricule\tEvènement\tFamille\tSociété'
const line = (site, date = '13/10/2026 06:00:00') => `${date}\t${site}\tUTR-01\t\t\t\tAlarme entrée éè\t\t`
const text = `Métadonnées\r\n${header}\r\n${sites.map(s => line(s.code)).join('\r\n')}\r\n${line(sites[0].code)}\r\n`
const events = parseTXT(text)
test('TXT : métadonnées, CRLF/LF, champs vides, ordre et doublons', () => {
  assert.equal(events.length, 7)
  assert.deepEqual(events[0], events[6])
  assert.equal(events[0].utilisateur, '')
  assert.equal(events[0].evenement, 'Alarme entrée éè')
  assert.deepEqual(parseTXT(text.replaceAll('\r\n', '\n')), events)
  assert.throws(() => parseTXT('invalide'), /En-têtes/)
  assert.throws(() => parseTXT(`${header}\na\tb`), /colonnes/)
})
test('UTF-8 strict, repli Windows-1252 et accents', () => {
  assert.equal(decodeTXT(new TextEncoder().encode(text)).encoding, 'utf-8')
  const ansi = Uint8Array.from([...text].map(c => c.charCodeAt(0)))
  assert.equal(decodeTXT(ansi).encoding, 'windows-1252')
  assert.deepEqual(parseTXT(decodeTXT(ansi).text), events)
  assert.throws(() => decodeTXT(ansi, 'utf-8'))
  assert.equal(decodeTXT(ansi, 'windows-1252').text, text)
})
test('Six codes exacts, recherche, dates multiples et dates invalides', () => {
  sites.forEach((site, i) => assert.equal(filterEvents(events, site.code).length, i === 0 ? 2 : 1))
  assert.equal(filterEvents(events, '', 'entree').length, 7)
  assert.equal(period(events), '2026-10-13')
  assert.equal(period([...events, { date: '14/10/2026 01:00:00' }]), '2026-10-13 au 2026-10-14')
  assert.equal(eventDate('31/02/2026'), null)
  assert.equal(eventDate('2026-10-13T01:00'), '2026-10-13')
})
test('Excel individuel : réouverture, valeurs, fusions, bordures et impression', async () => {
  const rows = filterEvents(events, sites[0].code)
  const result = new ExcelJS.Workbook()
  await result.xlsx.load(await individualWorkbook(sites[0], rows).xlsx.writeBuffer())
  const sheet = result.getWorksheet('synchronic')
  assert.equal(sheet.rowCount, 4)
  assert.equal(sheet.getCell('A1').value, 'HISTORIQUE UG BRED BANQUE AMBILOBE 2026-10-13')
  assert.ok(sheet.getCell('D1').isMerged)
  assert.deepEqual(sheet.getRow(2).values.slice(1), headers)
  assert.equal(sheet.getCell('D3').value, rows[0].evenement)
  assert.equal(sheet.getCell('C3').value, '')
  assert.equal(sheet.getCell('D4').border.bottom.style, 'thin')
  assert.equal(sheet.pageSetup.orientation, 'landscape')
  assert.equal(sheet.pageSetup.fitToWidth, 1)
  assert.equal(sheet.pageSetup.fitToHeight, 0)
  assert.equal(sheet.pageSetup.printTitlesRow, '1:2')
  assert.equal(sheet.views[0].showGridLines, false)
  for (let row = 1; row <= 4; row++) {
    for (let col = 1; col <= 4; col++) {
      for (const side of ['top', 'bottom', 'left', 'right']) assert.equal(sheet.getRow(row).getCell(col).border[side].style, 'thin')
    }
  }
})
test('Groupé : six sections dynamiques, quatre colonnes, validations finales', async () => {
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await groupedWorkbook(events).xlsx.writeBuffer())
  const sheet = book.getWorksheet('synchronic')
  const titles = []
  sheet.eachRow(row => { if (String(row.getCell(1).value).startsWith('HISTORIQUE')) titles.push(row.getCell(1).value) })
  assert.equal(titles.length, 6)
  sites.forEach((s, i) => assert.ok(titles[i].includes(s.nom.toUpperCase())))
  assert.equal(sheet.columnCount, 4)
  assert.deepEqual(sheet.lastRow.values.slice(1), ['CTM', 'Admin Tech', 'Adj Resp Tech', 'Direction'])
  assert.throws(() => groupedWorkbook([]), /Aucun/)
})
test('ZIP : six classeurs lisibles, aucun fichier vide pour site absent', async () => {
  const zip = await JSZip.loadAsync(await zipReports(events))
  assert.equal(Object.keys(zip.files).length, 6)
  for (const file of Object.values(zip.files)) {
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(await file.async('uint8array'))
    assert.ok(book.getWorksheet('synchronic').rowCount >= 3)
  }
  const partial = await JSZip.loadAsync(await zipReports(events.slice(0, 1)))
  assert.equal(Object.keys(partial.files).length, 1)
  await assert.rejects(() => zipReports([]), /Aucun/)
})
test('Présentation client SK239 : cellules vides bordées, texte multiligne, zone imprimée et remarques intactes', async () => {
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('Rapports')
  const widths = [10, 20, 13, 43, 24, 32]
  sheet.columns = widths.map(width => ({ width }))
  sheet.addRow(['RAPPORT CTM — SITE CLIENT'])
  sheet.mergeCells('A1:F1')
  styleReportRow(sheet.getRow(1), widths, { title: true })
  styleReportRow(sheet.addRow(['Acct', 'CallNO', 'Detector', 'AlarmInfo', 'AlarmTime', 'HandleRemark']), widths, { header: true })
  const remark = 'Première ligne\nDeuxième ligne\nTroisième ligne'
  styleReportRow(sheet.addRow(['0311', '+2610000000', '', 'Alarme', '2026-10-13 06:00', remark]), widths)
  configureClientSheet(sheet, widths)
  const saved = new ExcelJS.Workbook()
  await saved.xlsx.load(await book.xlsx.writeBuffer())
  const result = saved.getWorksheet('Rapports')
  assert.equal(result.getCell('F3').value, remark)
  assert.equal(result.getCell('A3').value, '0311')
  assert.equal(result.getCell('C3').border.right.style, 'thin')
  assert.ok(result.getRow(3).height >= 55)
  assert.equal(result.pageSetup.printArea, 'A1:F3')
  assert.equal(result.pageSetup.fitToHeight, 0)
  assert.ok(result.headerFooter.oddFooter.includes('&P / &N'))
  assert.ok(reportRowHeight(['Texte très long '.repeat(20)], [20]) > 100)
})
