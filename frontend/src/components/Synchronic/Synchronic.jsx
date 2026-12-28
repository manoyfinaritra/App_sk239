import { logActivity } from '../../services/activity'
import { useRef, useState } from 'react'
import { Alert, Button, Form, Spinner } from 'react-bootstrap'
import { saveAs } from 'file-saver'
import { decodeTXT, parseTXT, filterEvents, sites } from '../../services/synchronic/parser'
import { period } from '../../services/synchronic/dates'
import { headers, individualWorkbook, groupedWorkbook, zipReports, reportName } from '../../services/synchronic/excel'

export default function Synchronic({ onEventsChange }) {
  const [events, setEvents] = useState([])
  const [file, setFile] = useState(null)
  const [encoding, setEncoding] = useState('auto')
  const [decoded, setDecoded] = useState('')
  const [site, setSite] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [page, setPage] = useState(1)
  const request = useRef(0)
  const rows = filterEvents(events, site, search)
  const detected = new Set(events.map(event => event.site.trim())).size
  const known = events.filter(event => sites.some(s => s.code === event.site.trim()))
  async function importFile(nextFile, nextEncoding) {
    const id = ++request.current
    onEventsChange?.([])
    setFile(nextFile); setEncoding(nextEncoding); setEvents([]); setError(''); setDecoded(''); setPage(1)
    if (!nextFile) return
    if (!/\.txt$/i.test(nextFile.name)) { setError('Veuillez choisir un fichier .txt.'); return }
    setBusy('import')
    try {
      const result = decodeTXT(await nextFile.arrayBuffer(), nextEncoding)
      const parsed = parseTXT(result.text)
      if (id !== request.current) return
      onEventsChange?.(parsed)
      setEvents(parsed); setDecoded(result.encoding)
      void logActivity('import_synchronic', `TXT lu : ${nextFile.name} — ${parsed.length} événement(s) — encodage ${result.encoding} — période des événements : ${period(parsed)}.`)
      if (!parsed.length) setError('Le fichier ne contient aucun événement.')
    } catch (err) { if (id === request.current) setError(err.message) }
    finally { if (id === request.current) setBusy('') }
  }
  async function download(kind) {
    setBusy(kind); setError('')
    try {
      let data, name
      if (kind === 'individual') {
        const selected = sites.find(s => s.code === site)
        const selectedEvents = filterEvents(events, site)
        data = await individualWorkbook(selected, selectedEvents).xlsx.writeBuffer()
        name = `${reportName(selected, selectedEvents)}.xlsx`
      } else if (kind === 'zip') {
        data = await zipReports(events); name = `RAPPORTS SYNCHRONIC ${period(known)}.zip`
      } else {
        data = await groupedWorkbook(events).xlsx.writeBuffer(); name = `RAPPORT SYNCHRONIC BRED BANQUE ${period(known)}.xlsx`
      }
      saveAs(new Blob([data], { type: kind === 'zip' ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name)
      void logActivity('export_synchronic', `${kind === 'zip' ? 'Archive ZIP' : kind === 'group' ? 'Rapport groupé' : 'Excel individuel'} préparé : ${name}`)
    } catch (err) { setError(err.message) } finally { setBusy('') }
  }
  return <div className='synchronic-page'>
    <section className='section-card import-grid'>
      <div><h2 className='h6'>Importer un fichier TXT</h2><Form.Label htmlFor='syn-file'>Historique Synchronic · UTF-8 ou Windows-1252</Form.Label><Form.Control id='syn-file' type='file' accept='.txt,text/plain' disabled={!!busy} onChange={e => importFile(e.target.files[0], encoding)} /><small className='text-secondary'>{file?.name || 'Aucun fichier importé'}{decoded && ` · ${decoded}`}</small></div>
      <div><Form.Label htmlFor='syn-encoding'>Encodage du fichier</Form.Label><Form.Select id='syn-encoding' value={encoding} disabled={!!busy} onChange={e => importFile(file, e.target.value)}><option value='auto'>Automatique</option><option value='utf-8'>UTF-8</option><option value='windows-1252'>Windows-1252 (ANSI)</option></Form.Select></div>
    </section>
    {busy && <p role='status' className='mt-3'><Spinner size='sm' /> {busy === 'import' ? 'Lecture du fichier…' : 'Préparation du téléchargement…'}</p>}
    {error && <Alert variant='danger' className='mt-3'>{error}</Alert>}
    <div className='syn-stats'>{[['list-ul', 'Événements', events.length], ['buildings', 'Sites détectés', detected], ['calendar3', 'Période', events.length ? period(events) : '—'], ['file-earmark-text', 'Fichier', file?.name || '—']].map(([icon, label, value]) => <div className='section-card stat' key={label}><i className={`bi bi-${icon}`} /><div><small>{label}</small><strong>{value}</strong></div></div>)}</div>
    {!!events.length && known.length !== events.length && <Alert variant='warning'>{events.length - known.length} événement(s) de sites non configurés restent consultables et ne sont pas inclus dans les exports des six sites.</Alert>}
    <section className='section-card'><h2 className='h6'>Historique des événements</h2>
      <div className='syn-filters'><div><Form.Label htmlFor='syn-site'>Filtrer par site</Form.Label><Form.Select id='syn-site' value={site} onChange={e => { setSite(e.target.value); setPage(1) }}><option value=''>Tous les sites</option>{[...new Set([...sites.map(s => s.code), ...events.map(e => e.site.trim())])].map(code => <option key={code} value={code}>{sites.find(s => s.code === code)?.nom || code}</option>)}</Form.Select></div><div><Form.Label htmlFor='syn-search'>Rechercher un événement</Form.Label><Form.Control id='syn-search' type='search' value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder='Interface, utilisateur, événement…' /></div><span>{rows.length} événement(s)</span></div>
      <div className='history-table-wrap'><table className='table table-hover history-table'><thead><tr>{!site && <th>Site</th>}{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice((page - 1) * 100, page * 100).map((event, index) => <tr key={index}>{!site && <td>{sites.find(s => s.code === event.site.trim())?.nom || event.site}</td>}<td>{event.date}</td><td>{event.interface}</td><td>{event.utilisateur}</td><td>{event.evenement}</td></tr>)}{!rows.length && <tr><td colSpan={site ? 4 : 5} className='empty-state'>{events.length ? 'Aucun événement ne correspond aux filtres.' : 'Importez un fichier TXT pour consulter les événements.'}</td></tr>}</tbody></table></div>
      {rows.length > 100 && <div className='d-flex gap-3 align-items-center mt-3'><Button disabled={page === 1} onClick={() => setPage(page - 1)}>Précédent</Button><span>{page} / {Math.ceil(rows.length / 100)}</span><Button disabled={page * 100 >= rows.length} onClick={() => setPage(page + 1)}>Suivant</Button></div>}
      <div className='syn-exports'><Button variant='success' disabled={!!busy || !sites.some(s => s.code === site) || !filterEvents(events, site).length} onClick={() => download('individual')}><i className='bi bi-file-earmark-excel me-2' />Exporter Excel</Button><Button disabled={!!busy || !known.length} onClick={() => download('zip')}><i className='bi bi-file-earmark-zip me-2' />Exporter ZIP</Button><Button className='group-export' disabled={!!busy || !known.length} onClick={() => download('group')}><i className='bi bi-files me-2' />Rapport Physique</Button></div><small className='text-secondary'>Excel individuel : sélectionnez un site. Les exports incluent tous ses événements ; ZIP et rapport groupé incluent les six sites disponibles.</small>
    </section>
  </div>
}
