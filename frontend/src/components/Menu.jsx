import { logActivity } from '../services/activity'
import { configureClientSheet, styleReportRow, styleValidation } from '../services/reportStyles.js'
import { Button, Modal, Spinner } from 'react-bootstrap'
import { useMemo, useState } from 'react'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

function Menu({ onNewReport, reports, onDeleteReportEvents, onRefreshReports, page, onShowAdministration, canManageSites = false, isDeletingReports = false, isSavingReport = false }) {

  const [showReports, setShowReports] = useState(false)
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedSite, setSelectedSite] = useState('')
  // Chargements affichés jusqu'à la fin de chaque action base.
  const [refreshing, setRefreshing] = useState(false)
  const [deletingSite, setDeletingSite] = useState('')
  const [exporting, setExporting] = useState(false)

  // Noms de sites distincts pour le filtre par banque.
  const siteOptions = useMemo(() => [...new Set((reports || []).map(event => event.site || event.title || 'Site non renseigné'))].sort((a, b) => a.localeCompare(b)), [reports])

  // `reports` = événements plats venus de la table `rapport` (1 ligne = 1 alarme).
  const reportEvents = useMemo(() => (reports || []).filter(event => {
    const date = (event.date_rapport || event.reportDate || event.alarm_time || event.alarmTime || '').slice(0, 10) || ''
    const site = event.site || event.title || 'Site non renseigné'
    return (!selectedDate || date === selectedDate) && (!selectedSite || site === selectedSite)
  }).map(event => ({
    ...event,
    site: event.site || event.title || 'Site non renseigné',
    acct: event.acct ?? '',
    callNo: event.call_no ?? event.callNo ?? event.CallNO ?? '',
    detector: event.detector ?? event.Detector ?? '',
    alarmInfo: event.alarm_info ?? event.alarmInfo ?? event.AlarmInfo ?? '',
    alarmTime: event.alarm_time ?? event.alarmTime ?? event.AlarmTime ?? (event.date_rapport || '').replace('T', ' '),
    reportDate: event.date_rapport || event.reportDate || '',
    negativeAlarm: event.handle_remark ?? event.handleRemark ?? event.negativeAlarm ?? '',
    handleRemark: event.handle_remark ?? event.handleRemark ?? event.negativeAlarm ?? '',
    dbId: event.dbId ?? event.id,
    id: event.id,
    reportId: event.id,
    rowIndex: event.id
  })), [reports, selectedDate, selectedSite])

  const [groupBySite, setGroupBySite] = useState(true)
  const openReports = async (grouped) => {
    setGroupBySite(grouped)
    setShowReports(true)
    setRefreshing(true)
    try { await onRefreshReports?.() } finally { setRefreshing(false) }
  }
  const eventsBySite = useMemo(() => reportEvents.reduce((groups, event) => {
    groups[event.site] = [...(groups[event.site] || []), event]
    return groups
  }, {}), [reportEvents])

  const handleExportByDate = async () => {
    setExporting(true)
    try {
      const workbook = new ExcelJS.Workbook()
      const worksheet = workbook.addWorksheet('Rapports')
      worksheet.columns = [
        { header: 'Acct', key: 'acct', width: 12 },
        { header: 'CallNO', key: 'callNo', width: 20 },
        { header: 'Detector', key: 'detector', width: 15 },
        { header: 'AlarmInfo', key: 'alarmInfo', width: 40 },
        { header: 'AlarmTime', key: 'alarmTime', width: 25 },
        { header: 'HandleRemark', key: 'handleRemark', width: 30 }
      ]
      worksheet.spliceRows(1, 1)

      const widths = [10, 20, 13, 43, 24, 32]
      const styleEventRow = row => styleReportRow(row, widths)
      const addHeader = () => styleReportRow(worksheet.addRow(['Acct', 'CallNO', 'Detector', 'AlarmInfo', 'AlarmTime', 'HandleRemark']), widths, { header: true })

      Object.entries(eventsBySite).forEach(([site, events], index) => {
        if (index) worksheet.lastRow.addPageBreak()
        const siteRow = worksheet.addRow([`RAPPORT CTM — ${site} — ${selectedDate}`])
        worksheet.mergeCells(`A${siteRow.number}:F${siteRow.number}`)
        styleReportRow(siteRow, widths, { title: true })
        addHeader()
        events.forEach(event => styleEventRow(worksheet.addRow(event)))
      })

      // Zone réservée aux signatures, imprimée sous le tableau.
      worksheet.addRow([]).height = 22
      worksheet.addRow([]).height = 22
      const signatureRow = worksheet.addRow(['CTM', '', 'Admin Tech', '', 'Adj Resp Tech', 'Direction'])
      styleValidation(signatureRow, 6)
      configureClientSheet(worksheet, widths, { titleRows: Object.keys(eventsBySite).length === 1 ? '1:2' : null })
      const buffer = await workbook.xlsx.writeBuffer()
      const safeSite = selectedSite.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim()
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Rapports_${selectedDate}${safeSite ? `_${safeSite}` : ''}.xlsx`)
      void logActivity('export_sites', `Excel préparé — date du rapport : ${selectedDate} — ${selectedSite || 'Tous les sites'} — ${reportEvents.length} événement(s).`)
    } finally {
      setExporting(false)
    }
  }

  const handleDeleteSite = async (events) => {
    if (!events.length) return

    const site = events[0].site
    const confirmed = window.confirm(`Supprimer les ${events.length} événement(s) de « ${site} » pour la date affichée ?`)
    if (!confirmed) return
    setDeletingSite(site)
    try {
      await onDeleteReportEvents(events)
    } catch (error) {
      console.error(error)
      window.alert(error?.message || 'Suppression impossible.')
    } finally {
      setDeletingSite('')
    }
  }
  return (
    <>

      <nav className={`sk-tabs ${canManageSites ? '' : 'sk-tabs-operator'}`} aria-label='Navigation SK239'>
        <button className={page === 'report' ? 'active' : ''} onClick={onNewReport}><i className='bi bi-file-earmark-plus' /> Nouveau rapport</button>
        <button className={page === 'list' ? 'active' : ''} onClick={() => openReports(false)}><i className='bi bi-list-ul' /> Liste des rapports</button>
        <button onClick={() => openReports(true)}><i className='bi bi-bar-chart' /> Rapports par site <small>({reports.length})</small></button>
        {canManageSites && <button className={page === 'administration' ? 'active' : ''} onClick={onShowAdministration}><i className='bi bi-gear' /> Administration des sites</button>}
      </nav>

      {page === "report" && <div className='bg-primary' style={{display : "flex",alignItems : "center", justifyContent : "flex-end",gap : "7px"}}>
        
       
          <input className='form-check' type="checkbox" name="" id="savedansbase" />
         <label className='form-check-label' htmlFor="savedansbase">
          Enregistrer dans la base de donnée ?
        </label>
       
      </div>}

      <Modal show={showReports} onHide={() => setShowReports(false)} className='report-modal' size='xl' fullscreen='md-down' centered scrollable>
        <Modal.Header closeButton><div><Modal.Title>{groupBySite ? 'Rapports par site' : 'Liste des rapports'}</Modal.Title><p className='mb-0 modal-subtitle'>Tous les événements exportés, regroupés par banque.</p></div></Modal.Header>
        <Modal.Body>
          <div className='history-filters mb-4'>
            <div>
              <label htmlFor='report-date'>Date du rapport</label>
              <input id='report-date' type='date' value={selectedDate} onChange={event => setSelectedDate(event.target.value)} />
            </div>
            <div>
              <label htmlFor='report-site'>Nom du site</label>
              <select id='report-site' value={selectedSite} onChange={event => setSelectedSite(event.target.value)}>
                <option value=''>Tous les sites</option>
                {siteOptions.map(site => <option key={site} value={site}>{site}</option>)}
              </select>
            </div>
            {selectedDate && <Button variant='outline-secondary' size='sm' onClick={() => setSelectedDate('')}>Toutes les dates</Button>}
            {selectedSite && <Button variant='outline-secondary' size='sm' onClick={() => setSelectedSite('')}>Tous les sites</Button>}
            <span className='history-result'>{refreshing ? (<span className='d-inline-flex align-items-center gap-2'><Spinner as="span" animation="border" size="sm" role="status" />Chargement...</span>) : (<>{reportEvents.length >= 999 ? '999+' : reportEvents.length} événement{reportEvents.length !== 1 ? 's' : ''}</>)}{isDeletingReports && ' • Suppression en cours...'}{isSavingReport && ' • Enregistrement en cours...'}</span>
            {<Button title={'Vous devez filtrer par date'} disabled={!selectedDate || exporting} className='history-export' size='sm' onClick={handleExportByDate}>{exporting ? (<><Spinner as="span" animation="border" size="sm" role="status" className='me-1' />Export...</>) : (<><i className='bi bi-file-earmark-spreadsheet me-1'></i>Exporter en Excel</>)}</Button>}
          </div>
          {reportEvents.length === 0 ?
            <div className='history-empty'>
              <i className='bi bi-folder2-open'></i>
              <p>{reports.length >= 999 ? '999+' : reports.length} rapports exportés pour le moment.</p></div> : (
              <div className='site-report-list'>{Object.entries(groupBySite ? eventsBySite : { 'Tous les rapports': reportEvents }).map(([site, events]) => <section className='site-report-card' key={site}>
                <div className='site-report-title'>
                  <div>
                    <i className='bi bi-bank me-2'></i>
                    {site}

                  </div>
                  <span className=' d-flex align-items-center gap-2'>
                    {events.length >= 999 ? '999+' : events.length} événement{events.length !== 1 ? 's' : ''}
                    <Button size='sm' variant='outline-danger' disabled={deletingSite === site || isDeletingReports} onClick={() => handleDeleteSite(events)} title={`Supprimer les événements affichés du groupe "${site}"`}><span className='visually-hidden'>Supprimer</span>
                      {(deletingSite === site || (isDeletingReports && deletingSite === site)) ? <Spinner as="span" animation="border" size="sm" role="status" /> : <i className='bi bi-trash'></i>}</Button>
                  </span>

                </div>
                <div className='history-table-wrap'>
                  <table className='table table-hover align-middle history-table'><thead>
                    <tr>
                      {!groupBySite && <th>Site</th>}<th>Acct</th>
                      <th>Call No</th>
                      <th>Détecteur</th>
                      <th>Information d’alarme</th>
                      <th>Date et heure</th>
                      <th>HandleRemark</th>

                    </tr>
                  </thead>
                    <tbody>
                      {events.map(event =>
                        <tr key={event.id}>
                          {!groupBySite && <td>{event.site}</td>}<td>{event.acct}</td>
                          <td>{event.callNo}</td>
                          <td className='text-uppercase'>{event.detector}</td>
                          <td>{event.alarmInfo}</td>
                          <td>{event.alarmTime || event.reportDate?.replace('T', ' ')}</td>
                          <td>{event.negativeAlarm || ""}</td>
                        </tr>)}
                    </tbody>
                  </table>
                </div>
              </section>)}</div>
            )}
        </Modal.Body>
        <Modal.Footer><Button variant='secondary' onClick={() => setShowReports(false)}>Fermer X</Button></Modal.Footer>
      </Modal>
    </>
  )
}

export default Menu
