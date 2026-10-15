// Présentation commune aux rapports clients SK239 et Synchronic.
export const reportColors = { ink: 'FF172B4D', navy: 'FF0D2742', line: 'FF7F8FA3', pale: 'FFEAF0F6', white: 'FFFFFFFF' }
export const reportBorder = Object.fromEntries(['top', 'bottom', 'left', 'right'].map(side => [side, { style: 'thin', color: { argb: reportColors.line } }]))

// Estimation prudente du retour à la ligne, y compris les sauts de ligne saisis.
// Les colonnes Excel sont exprimées en largeur de caractères, pas en points.
export function reportRowHeight(values, widths, minimum = 27) {
  const lines = values.map((value, i) => String(value ?? '').split(/\r\n|\n|\r/).reduce((total, line) => {
    const capacity = Math.max(6, Math.floor((widths[i] - 2) * .95))
    let current = 0, count = 1
    for (const word of line.split(/\s+/)) {
      if (current && current + word.length + 1 > capacity) { count++; current = 0 }
      const length = word.length + (current ? 1 : 0)
      current += length
      while (current > capacity) { count++; current -= capacity }
    }
    return total + count
  }, 0))
  return Math.min(409, Math.max(minimum, Math.max(1, ...lines) * 15 + 10))
}

export function styleReportRow(row, widths, { header = false, title = false } = {}) {
  const values = widths.map((_, i) => row.getCell(i + 1).value)
  row.height = title ? Math.max(32, reportRowHeight([values[0]], [widths.reduce((sum, width) => sum + width, 0)], 32)) : reportRowHeight(values, widths, header ? 30 : 27)
  for (let col = 1; col <= widths.length; col++) {
    const cell = row.getCell(col)
    cell.border = structuredClone(reportBorder)
    cell.font = { name: 'Calibri', size: title ? 12 : 11, bold: header || title, color: { argb: title ? reportColors.white : reportColors.ink } }
    cell.alignment = { horizontal: title || header || col === 1 ? 'center' : 'left', vertical: 'middle', wrapText: true, indent: title || header ? 0 : 1 }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: title ? reportColors.navy : header ? reportColors.pale : reportColors.white } }
    // Un texte commençant par '=' reste une valeur texte ExcelJS, jamais une formule.
    if (!header && !title && typeof cell.value === 'string') cell.numFmt = '@'
  }
}

export function configureClientSheet(sheet, widths, { titleRows = '1:2' } = {}) {
  sheet.columns.forEach((column, i) => { column.width = widths[i] })
  sheet.properties.defaultRowHeight = 27
  sheet.pageSetup = {
    paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
    horizontalCentered: true, blackAndWhite: false,
    margins: { left: .3, right: .3, top: .45, bottom: .45, header: .18, footer: .18 },
    printArea: `A1:${sheet.getColumn(widths.length).letter}${sheet.rowCount}`,
    ...(titleRows ? { printTitlesRow: titleRows } : {}),
  }
  sheet.views = [{ state: 'frozen', ySplit: 2, showGridLines: false, zoomScale: 90 }]
  sheet.headerFooter.oddFooter = '&LCTM — Centre de télésurveillance&CPage &P / &N'
  sheet.workbook.creator = 'CTM'
  sheet.workbook.title = String(sheet.getCell('A1').value || 'Rapport CTM')
  sheet.workbook.subject = 'Rapport de télésurveillance'
}

export function styleValidation(row, columnCount) {
  row.height = 65
  for (let col = 1; col <= columnCount; col++) {
    const cell = row.getCell(col)
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: reportColors.navy } }
    cell.alignment = { horizontal: 'center', vertical: 'top', wrapText: true }
    cell.border = { top: { style: 'thin', color: { argb: reportColors.line } } }
  }
}
