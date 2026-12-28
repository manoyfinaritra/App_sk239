// ============================================================
// AlarmTable.jsx
// Tableau d'aperçu paginé + tri par date/heure ET par detector.
//
// ⭐ TRI IDENTIQUE À L'EXCEL :
//    - Priorité 1 : timestamp (date + heure)
//    - Priorité 2 : detector (ordre alphabétique) quand l'heure est égale
//
// Exemple :
//   07:27 | 01
//   07:27 | 02
//   07:28 | C1
//   07:28 | C3
//   07:46 | B2
//   07:46 | B3
//   07:48 | B1
// ============================================================

import { useMemo, useState, useEffect } from 'react'
import { groupAlarmsBySite } from './siteMapper'

const PAGE_SIZE = 50

export default function AlarmTable({
  alarms,
  sites,
  onExportPhysical,
  onExportZip,
  exportingXlsx,
  exportingZip,
}) {
  const { order } = useMemo(
    () => groupAlarmsBySite(alarms, sites || []),
    [alarms, sites]
  )
  const nbSites = order.length

  // ⭐ Pagination
  const [page, setPage] = useState(1)

  // ⭐ Tri : 'desc' = plus récent → plus ancien, 'asc' = plus ancien → plus récent
  const [sortOrder, setSortOrder] = useState('asc')

  // ⭐ Tri : timestamp + detector
  const sortedAlarms = useMemo(() => {
    const copy = [...alarms]
    copy.sort((a, b) => {
      const ta = a.timestamp || 0
      const tb = b.timestamp || 0

      // Priorité 1 : par timestamp
      if (ta !== tb) {
        return sortOrder === 'desc' ? tb - ta : ta - tb
      }

      // Priorité 2 : par detector (alphabétique)
      const da = (a.detector || '').toUpperCase()
      const db = (b.detector || '').toUpperCase()
      return sortOrder === 'desc' ? db.localeCompare(da) : da.localeCompare(db)
    })
    return copy
  }, [alarms, sortOrder])

  // Reset la page quand les alarmes changent ou le tri change
  useEffect(() => {
    setPage(1)
  }, [alarms.length, sortOrder])

  if (!alarms.length) {
    return (
      <div className="sk-card">
        <h3 className="sk-card-title">
          <i className="bi bi-table" /> Aperçu des alarmes
        </h3>
        <div className="sk-empty">
          <i className="bi bi-inbox" />
          <p>Aucune alarme à afficher. Importez un fichier NDJSON ou ajustez les filtres.</p>
        </div>
      </div>
    )
  }

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedAlarms.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const endIndex = Math.min(startIndex + PAGE_SIZE, sortedAlarms.length)
  const visibleAlarms = sortedAlarms.slice(startIndex, endIndex)

  const disabled = exportingXlsx || exportingZip || nbSites === 0

  function goToPage(p) {
    setPage(Math.max(1, Math.min(p, totalPages)))
  }

  function toggleSort() {
    setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))
  }

  return (
    <div className="sk-card">
      <div className="sk-card-header">
        <h3 className="sk-card-title">
          <i className="bi bi-table" /> Aperçu des alarmes ({sortedAlarms.length})
        </h3>

        <div className="sk-export-buttons">
          <button
            className="sk-btn sk-btn-primary"
            onClick={onExportPhysical}
            disabled={disabled}
            title="Générer UN fichier Excel (1 feuille sk239, tous les sites)"
          >
            {exportingXlsx ? (
              <><i className="bi bi-hourglass-split" /> Export…</>
            ) : (
              <><i className="bi bi-file-earmark-excel" /> Rapport physique (.xlsx)</>
            )}
          </button>

          <button
            className="sk-btn sk-btn-success"
            onClick={onExportZip}
            disabled={disabled}
            title={`Générer un ZIP avec ${nbSites} fichier(s) Excel (1 par site)`}
          >
            {exportingZip ? (
              <><i className="bi bi-hourglass-split" /> Export…</>
            ) : (
              <><i className="bi bi-file-earmark-zip" /> Export ZIP ({nbSites})</>
            )}
          </button>
        </div>
      </div>

      {nbSites > 0 && (
        <div className="sk-export-hint">
          <i className="bi bi-info-circle" />
          {' '}
          <strong>Rapport physique</strong> : 1 seul fichier Excel, feuille <code>sk239</code>, tous les sites.
          <br />
          <strong>Export ZIP</strong> : 1 fichier Excel par site ({nbSites} site{nbSites > 1 ? 's' : ''}).
        </div>
      )}

      {nbSites === 0 && alarms.length > 0 && (
        <div className="sk-export-hint sk-export-hint-warn">
          <i className="bi bi-exclamation-triangle" />
          {' '}Aucun site valide : les comptes ne commencent pas par 3 ou les sites n'ont pas de nom.
        </div>
      )}

      {/* ⭐ Barre tri + pagination */}
      <div className="sk-pagination-info">
        <span>
          Affichage <strong>{startIndex + 1}</strong> à <strong>{endIndex}</strong> sur <strong>{sortedAlarms.length}</strong>
        </span>

        <button
          className="sk-btn sk-btn-ghost sk-sort-btn"
          onClick={toggleSort}
          title="Inverser l'ordre du tri"
        >
          {sortOrder === 'desc' ? (
            <><i className="bi bi-sort-down" /> Plus récent → plus ancien</>
          ) : (
            <><i className="bi bi-sort-up" /> Plus ancien → plus récent</>
          )}
        </button>

        <span>
          Page <strong>{currentPage}</strong> / <strong>{totalPages}</strong>
        </span>
      </div>

      <div className="sk-table-wrap">
        <table className="sk-table">
          <thead>
            <tr>
              <th>ACCT</th>
              <th>CALLNO</th>
              <th>DETECTOR</th>
              <th>ALARMINFO</th>
              <th>ALARMTIME</th>
              <th>HANDLEREMARK</th>
            </tr>
          </thead>
          <tbody>
            {visibleAlarms.map((a) => {
              const isDisarm = /disarm/i.test(a.alarmInfoRaw || '')
              return (
                <tr key={a.dbId}>
                  <td>{a.acct}</td>
                  <td>{a.callno}</td>
                  <td>{a.detector}</td>
                  <td>
                    <span className={`sk-badge ${isDisarm ? 'sk-badge-danger' : 'sk-badge-success'}`}>
                      {a.alarmInfoFull || a.alarmInfoRaw}
                    </span>
                  </td>
                  <td>{a.alarmTime}</td>
                  <td>{a.handleRemark || ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="sk-pagination">
          <button
            className="sk-btn sk-btn-ghost"
            onClick={() => goToPage(1)}
            disabled={currentPage === 1}
            title="Première page"
          >
            <i className="bi bi-chevron-double-left" />
          </button>

          <button
            className="sk-btn sk-btn-ghost"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
            title="Page précédente"
          >
            <i className="bi bi-chevron-left" /> Précédent
          </button>

          <span className="sk-pagination-current">
            Page {currentPage} / {totalPages}
          </span>

          <button
            className="sk-btn sk-btn-ghost"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            title="Page suivante"
          >
            Suivant <i className="bi bi-chevron-right" />
          </button>

          <button
            className="sk-btn sk-btn-ghost"
            onClick={() => goToPage(totalPages)}
            disabled={currentPage === totalPages}
            title="Dernière page"
          >
            <i className="bi bi-chevron-double-right" />
          </button>
        </div>
      )}
    </div>
  )
}