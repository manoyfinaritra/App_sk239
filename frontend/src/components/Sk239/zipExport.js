// ============================================================
// zipExport.js
// Export ZIP : 1 fichier Excel par site à la racine du ZIP.
// ⚠️ buildSiteExcelBlob est maintenant ASYNC (exceljs).
// ============================================================

import JSZip from 'jszip'
import { buildSiteExcelBlob, buildSiteFileName } from './excelExport'
import { groupAlarmsBySiteWithStats } from './siteMapper'

export async function buildReportsZip(alarms, sites, isoDate) {
  const zip = new JSZip()

  const { groups, order, stats } = groupAlarmsBySiteWithStats(alarms, sites)

  // ⭐ On attend chaque blob (async) avant de l'ajouter au ZIP
  for (const siteName of order) {
    const siteAlarms = groups[siteName]
    const blob       = await buildSiteExcelBlob(siteAlarms, siteName, isoDate)
    const filename   = buildSiteFileName(siteName, isoDate)
    zip.file(filename, blob)
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  return { zipBlob, stats, nbSites: order.length }
}

export function downloadZip(zipBlob, filename = 'rapport_sk239.zip') {
  const url = URL.createObjectURL(zipBlob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}