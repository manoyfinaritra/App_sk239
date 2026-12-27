// ============================================================
// Sk239Import.jsx
// Import NDJSON → Filtre → DEUX exports distincts :
//   1. Rapport physique (.xlsx, feuille "sk239")
//   2. Export ZIP (.zip, 1 Excel par site)
// ⭐ buildSk239ExcelBlob est maintenant ASYNC (exceljs).
// ============================================================

import { useMemo, useRef, useState } from 'react'
import Swal from 'sweetalert2'

import ImportNdjson from './ImportNdjson'
import FilterBar from './FilterBar'
import AlarmTable from './AlarmTable'

import { parseNdjsonWithProgress, filterAlarms, getFilterOptions } from './ndjsonParser'
import { buildSk239ExcelBlob, buildReportFileName, resolveExportDate } from './excelExport'
import { buildReportsZip, downloadZip } from './zipExport'
import { groupAlarmsBySiteWithStats } from './siteMapper'

import './sk239-import.css'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function Sk239Import({ sites = [] }) {
  const [alarms, setAlarms]       = useState([])
  const [stats, setStats]         = useState(null)
  const [filters, setFilters]     = useState({
    dateFrom: '', dateTo: '', eventType: 'all', site: 'all',
  })
  const [exportingXlsx, setExportingXlsx] = useState(false)
  const [exportingZip,  setExportingZip]  = useState(false)

  const [isImporting, setIsImporting] = useState(false)
  const [progress, setProgress]       = useState(null)
  const cancelRef = useRef(false)

  async function handleImport(content, filename, error) {
    if (error || !content) {
      Swal.fire({ icon: 'error', title: 'Import impossible', text: error || 'Fichier vide' })
      return
    }

    cancelRef.current = false
    setIsImporting(true)
    setProgress({ percent: 0, message: 'Préparation…', current: 0, total: 0 })

    try {
      const result = await parseNdjsonWithProgress(
        content,
        (p) => setProgress(p),
        () => cancelRef.current
      )

      setAlarms(result.alarms)
      setStats({
        alarms:  result.alarms.length,
        ignored: result.ignored.length,
        errors:  result.errors.length,
      })

      if (result.alarms.length === 0) {
        Swal.fire({
          icon: 'warning',
          title: 'Aucune alarme trouvée',
          text: "Le fichier ne contient aucun SMS d'alarme valide.",
        })
      } else {
        Swal.fire({
          icon: 'success',
          title: 'Import terminé',
          text: `${result.alarms.length} alarme(s) détectée(s) dans ${filename}`,
          timer: 2000,
          showConfirmButton: false,
        })
      }
    } catch (err) {
      if (!err.message?.includes('annulé')) {
        Swal.fire({ icon: 'error', title: 'Erreur pendant l’import', text: err.message })
      }
    } finally {
      setIsImporting(false)
      setProgress(null)
      cancelRef.current = false
    }
  }

  function handleCancelImport() {
    cancelRef.current = true
  }

  const options = useMemo(() => getFilterOptions(alarms), [alarms])

  const filtered = useMemo(
    () => filterAlarms(alarms, filters),
    [alarms, filters]
  )

  const exportIsoDate = useMemo(
    () => resolveExportDate(filters, filtered),
    [filters, filtered]
  )

  // ==========================================================
  // EXPORT 1 : Rapport physique (.xlsx, feuille "sk239")
  // ==========================================================
  async function handleExportPhysical() {
    if (!filtered.length) {
      Swal.fire({ icon: 'info', title: 'Rien à exporter', text: 'Aucune alarme ne correspond au filtre.' })
      return
    }

    setExportingXlsx(true)
    try {
      const { order, stats: exportStats } = groupAlarmsBySiteWithStats(filtered, sites)

      if (order.length === 0) {
        Swal.fire({
          icon: 'warning',
          title: 'Aucun site à exporter',
          text: 'Aucune alarme valide (compte 3xx et site nommé) trouvée.',
        })
        return
      }

      // ⭐ Async maintenant
      const blob     = await buildSk239ExcelBlob(filtered, sites, exportIsoDate)
      const filename = buildReportFileName(exportIsoDate)

      downloadBlob(blob, filename)

      Swal.fire({
        icon: 'success',
        title: 'Rapport physique exporté',
        html: `
          <div style="text-align:left">
            <p>Le fichier <strong>${filename}</strong> a été téléchargé.</p>
            <p>Il contient <strong>${order.length} site(s)</strong> dans la feuille <code>sk239</code>.</p>
            <p>📅 Date utilisée : <strong>${exportIsoDate}</strong>.</p>
            ${exportStats.synchronic > 0 ? `<p>ℹ️ ${exportStats.synchronic} alarme(s) ignorée(s) (synchronic).</p>` : ''}
            ${exportStats.badAccount > 0 ? `<p>⚠️ ${exportStats.badAccount} alarme(s) ignorée(s) (compte hors 3xx).</p>` : ''}
            ${exportStats.noSiteName > 0 ? `<p>⚠️ ${exportStats.noSiteName} alarme(s) ignorée(s) (site sans nom).</p>` : ''}
          </div>
        `,
        timer: 4500,
        showConfirmButton: true,
        confirmButtonText: 'OK',
      })
    } catch (err) {
      console.error(err)
      Swal.fire({ icon: 'error', title: 'Erreur export Excel', text: err.message })
    } finally {
      setExportingXlsx(false)
    }
  }

  // ==========================================================
  // EXPORT 2 : ZIP (1 fichier Excel par site)
  // ==========================================================
  async function handleExportZip() {
    if (!filtered.length) {
      Swal.fire({ icon: 'info', title: 'Rien à exporter', text: 'Aucune alarme ne correspond au filtre.' })
      return
    }

    setExportingZip(true)
    try {
      const { zipBlob, stats: exportStats, nbSites } =
        await buildReportsZip(filtered, sites, exportIsoDate)

      if (nbSites === 0) {
        Swal.fire({
          icon: 'warning',
          title: 'Aucun site à exporter',
          text: 'Aucune alarme valide (compte 3xx et site nommé) trouvée.',
        })
        return
      }

      const zipName = `SK239_${exportIsoDate}.zip`
      downloadZip(zipBlob, zipName)

      Swal.fire({
        icon: 'success',
        title: 'Export ZIP réussi',
        html: `
          <div style="text-align:left">
            <p>Le fichier <strong>${zipName}</strong> a été téléchargé.</p>
            <p>Il contient <strong>${nbSites} fichier(s) Excel</strong>, un par site.</p>
            <p>📅 Date utilisée : <strong>${exportIsoDate}</strong>.</p>
            ${exportStats.synchronic > 0 ? `<p>ℹ️ ${exportStats.synchronic} alarme(s) ignorée(s) (synchronic).</p>` : ''}
            ${exportStats.badAccount > 0 ? `<p>⚠️ ${exportStats.badAccount} alarme(s) ignorée(s) (compte hors 3xx).</p>` : ''}
            ${exportStats.noSiteName > 0 ? `<p>⚠️ ${exportStats.noSiteName} alarme(s) ignorée(s) (site sans nom).</p>` : ''}
          </div>
        `,
        timer: 4500,
        showConfirmButton: true,
        confirmButtonText: 'OK',
      })
    } catch (err) {
      console.error(err)
      Swal.fire({ icon: 'error', title: 'Erreur export ZIP', text: err.message })
    } finally {
      setExportingZip(false)
    }
  }

  return (
    <div className="sk239-import">
      <ImportNdjson
        onImport={handleImport}
        stats={stats}
        progress={progress}
        isImporting={isImporting}
        onCancel={handleCancelImport}
      />

      {alarms.length > 0 && !isImporting && (
        <>
          <FilterBar
            filters={filters}
            setFilters={setFilters}
            options={options}
            count={filtered.length}
          />
          <AlarmTable
            alarms={filtered}
            sites={sites}
            onExportPhysical={handleExportPhysical}
            onExportZip={handleExportZip}
            exportingXlsx={exportingXlsx}
            exportingZip={exportingZip}
          />
        </>
      )}
    </div>
  )
}