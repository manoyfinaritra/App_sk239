// ============================================================
// AlarmTable.jsx
// Tableau d'aperçu paginé (50 lignes par page) + 2 boutons d'export.
//
// ⭐ PAGINATION : on n'affiche que 50 lignes à la fois.
//    → Le DOM ne contient jamais plus de 50 <tr>.
//    → L'interface reste fluide même avec 50 000 alarmes.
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

  // ⭐ État pour la pagination
  const [page, setPage] = useState(1)

  // ⭐ Reset la page quand les alarmes changent (nouveau filtre / import)
  useEffect(() => {
    setPage(1)
  }, [alarms.length])

  // Si aucune alarme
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

  // ⭐ Calcul de la pagination
  const totalPages = Math.max(1, Math.ceil(alarms.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const endIndex = Math.min(startIndex + PAGE_SIZE, alarms.length)
  const visibleAlarms = alarms.slice(startIndex, endIndex)

  const disabled = exportingXlsx || exportingZip || nbSites === 0

  function goToPage(p) {
    setPage(Math.max(1, Math.min(p, totalPages)))
  }

  return (
    <div className="sk-card">
      <div className="sk-card-header">
        <h3 className="sk-card-title">
          <i className="bi bi-table" /> Aperçu des alarmes ({alarms.length})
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

      {/* ⭐ Info pagination */}
      <div className="sk-pagination-info">
        <span>
          Affichage <strong>{startIndex + 1}</strong> à <strong>{endIndex}</strong> sur <strong>{alarms.length}</strong>
        </span>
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

      {/* ⭐ Boutons de pagination */}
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