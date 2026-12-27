// ============================================================
// AlarmTable.jsx
// Tableau d'aperçu + DEUX boutons d'export :
//   - 📄 Exporter rapport physique (.xlsx)
//   - 🗜️ Exporter ZIP (.zip, 1 Excel par site)
// ============================================================

import { useMemo } from 'react'
import { groupAlarmsBySite } from './siteMapper'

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

  const disabled = exportingXlsx || exportingZip || nbSites === 0

  return (
    <div className="sk-card">
      <div className="sk-card-header">
        <h3 className="sk-card-title">
          <i className="bi bi-table" /> Aperçu des alarmes ({alarms.length})
        </h3>

        {/* ⭐ DEUX boutons d'export côte à côte */}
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
            {alarms.map((a) => {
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
    </div>
  )
}