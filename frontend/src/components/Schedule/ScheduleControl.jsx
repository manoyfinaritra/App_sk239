import { useState } from 'react'
import { Alert, Button, Form } from 'react-bootstrap'
import { analyzeSchedules, scheduleEvents } from '../../services/schedules.js'

const labels = { anomaly: 'Hors plage', incomplete: 'Données incomplètes', compliant: 'Dans la plage' }
export default function ScheduleControl({ reports, sites, synchronicEvents, onRefresh, onOpenSynchronic }) {
  const [source, setSource] = useState('sk239')
  const [today] = useState(() => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10))
  const [day, setDay] = useState('')
  const [search, setSearch] = useState('')
  const [onlyAnomalies, setOnlyAnomalies] = useState(false)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const events = source === 'sk239' ? reports : synchronicEvents
  const dates = [...new Set(scheduleEvents(events, source, { mainDoorOnly: true }).recognized.map(e => e.date))].sort()
  const date = day || dates.at(-1) || today
  const analysis = analyzeSchedules(events, sites, date, source)
  const rows = analysis.rows.filter(row => row.site.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')) && (!onlyAnomalies || row.status === 'anomaly'))
  async function refresh() { setRefreshing(true); setError(''); try { await onRefresh() } catch (err) { setError(err.response?.data?.message || err.message || 'Actualisation impossible.') } finally { setRefreshing(false) } }

  return <div className='schedule-page'>
    <section className='section-card mb-3'><div className='d-flex flex-wrap justify-content-between align-items-start gap-3'><div><h2 className='h5'>Contrôle des horaires des banques</h2><p className='section-subtitle mb-0'>Ouverture à partir de <strong>06:00</strong> · fermeture au plus tard à <strong>21:30</strong> · heure de Madagascar.</p></div>{source === 'sk239' ? <Button variant='outline-secondary' disabled={refreshing} onClick={refresh}>{refreshing ? 'Actualisation…' : 'Actualiser les rapports'}</Button> : <Button variant='outline-secondary' onClick={onOpenSynchronic}>Importer dans Synchronic</Button>}</div>
      <div className='activity-filters mt-3'><div><Form.Label htmlFor='schedule-source'>Source des événements</Form.Label><Form.Select id='schedule-source' value={source} onChange={e => { setSource(e.target.value); setDay('') }}><option value='sk239'>SK239 — rapports enregistrés</option><option value='synchronic'>Synchronic — TXT importé</option></Form.Select></div><div><Form.Label htmlFor='schedule-date'>Journée contrôlée</Form.Label><Form.Control id='schedule-date' type='date' value={date} onChange={e => setDay(e.target.value)} /></div><div><Form.Label htmlFor='schedule-search'>Rechercher une banque</Form.Label><Form.Control id='schedule-search' type='search' value={search} onChange={e => setSearch(e.target.value)} /></div></div>
      <Form.Check id='schedule-only-anomalies' className='mt-3' label='Afficher uniquement les banques hors plage' checked={onlyAnomalies} onChange={e => setOnlyAnomalies(e.target.checked)} />
    </section>
    {error && <Alert variant='danger'>{error}</Alert>}
    {source === 'synchronic' && !events.length && <Alert variant='info'>Importez d’abord un TXT dans Synchronic. Le contrôle utilise les événements de ce fichier pendant la session.</Alert>}
    {!!analysis.invalid && <Alert variant='warning'>{analysis.invalid} événement(s) d’ouverture/fermeture ignoré(s) car leur date ou heure est invalide.</Alert>}
    <div className='syn-stats'>{[['Banques contrôlées', analysis.rows.length], ['Hors plage', analysis.rows.filter(r => r.status === 'anomaly').length], ['Dans la plage', analysis.rows.filter(r => r.status === 'compliant').length], ['Données incomplètes', analysis.rows.filter(r => r.status === 'incomplete').length]].map(([label, value]) => <div className='section-card stat' key={label}><div><small>{label}</small><strong>{value}</strong></div></div>)}</div>
    <section className='section-card'><h2 className='h6'>Résultats du {date}</h2><div className='history-table-wrap'><table className='table table-hover history-table'><thead><tr><th>Banque / site</th><th>Première ouverture</th><th>Dernière fermeture</th><th>Résultat</th><th>Événements retenus</th><th>Détails</th></tr></thead><tbody>{rows.map(row => <tr key={row.site}><td>{row.site}</td><td className='activity-timestamp'>{row.opening}<small className='d-block text-secondary'>{row.openingBy}</small></td><td className='activity-timestamp'>{row.closing}<small className='d-block text-secondary'>{row.closingBy}</small></td><td><span className={`badge ${row.status === 'anomaly' ? 'bg-danger' : row.status === 'compliant' ? 'bg-success' : 'bg-secondary'}`}>{labels[row.status]}</span></td><td>{row.count}</td><td>{row.reasons.join(' · ') || 'Aucune ouverture avant 06:00 ni fermeture après 21:30 observée.'}</td></tr>)}{!rows.length && <tr><td colSpan='6' className='empty-state'>Aucune banque ne correspond aux filtres.</td></tr>}</tbody></table></div>
      <p className='section-subtitle mt-3 mb-0'>SK239 : C = ouverture, B = fermeture ; numéros 1/4/7 = porte principale, 2/5/8 = GAB de l’agence, 3/6/9 = coffre. Responsables : 1–3 DA, 4–6 SA, 7–9 CCL. Le contrôle 06:00–21:30 de l’agence retient uniquement sa porte principale (C1/C4/C7 et B1/B4/B7). Les sites GAB autonomes, qui utilisent uniquement C1/B1, sont exclus de cette règle d’horaires des agences. Synchronic : mise en arrêt = ouverture ; mise en marche = fermeture, pour tous les groupes des six sites configurés. Le groupe et l’utilisateur sont affichés lorsqu’ils sont présents dans le TXT. Les badges et apparitions/disparitions d’alarme ne sont pas interprétés comme des ouvertures. Le contrôle compare les heures à la seconde, sans tolérance implicite après 21:30:00. Une donnée absente n’est pas une preuve de non-respect. Ce contrôle porte sur les événements disponibles, sans surveillance en temps réel.</p>
    </section>
  </div>
}
