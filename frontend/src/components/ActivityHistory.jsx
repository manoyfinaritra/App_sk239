import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Form, Spinner } from 'react-bootstrap'
import Api from './Api'
import { activityLabels } from '../services/activity'
import { activityDateTime, activityLocalInput, activityInputISO } from '../services/activityDates'

export default function ActivityHistory() {
  const [mode, setMode] = useState('48h')
  const [from, setFrom] = useState(() => activityLocalInput(Date.now() - 48 * 3600000))
  const [until, setUntil] = useState(() => activityLocalInput(Date.now()))
  const [operator, setOperator] = useState('')
  const [module, setModule] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const request = useRef(0)
  const filters = useRef(null)

  const load = useCallback((params, signal) => {
    const id = ++request.current
    const { rolling: isRolling, ...query } = params
    return Api.get('data.php', { params: { action: 'getActivity', ...query }, signal })
      .then(response => {
        if (!response.data.success) throw new Error(response.data.message)
        if (id === request.current && !signal?.aborted) {
          setResult(response.data)
          filters.current = { ...params, rolling: isRolling ?? !params.from }
        }
      })
      .catch(err => {
        if (id === request.current && !signal?.aborted) {
          setError(err.response?.data?.message || err.message || 'Historique indisponible.')
          setResult(null)
        }
      })
      .finally(() => { if (id === request.current && !signal?.aborted) setLoading(false) })
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    load({ page: 1 }, controller.signal)
    return () => controller.abort()
  }, [load])

  function startLoad(params) { setLoading(true); setError(''); void load(params) }
  function refresh() {
    const params = { ...(filters.current || {}), page: 1 }
    if (params.rolling) { delete params.from; delete params.until }
    startLoad(params)
  }

  function apply(event) {
    event.preventDefault()
    try {
      const params = { user_id: operator, module, page: 1 }
      if (mode === 'custom') {
        params.from = activityInputISO(from); params.until = activityInputISO(until)
        if (params.from >= params.until) throw new Error('La fin doit être après le début de la période.')
      }
      startLoad(params)
    } catch (err) { setError(err.message) }
  }

  return <section className='section-card activity-history'>
    <div className='d-flex justify-content-between align-items-start gap-3 mb-3'><div><h2 className='h5'>Journal de relève</h2><p className='section-subtitle mb-0'>Date et heure des actions dans l’application · Madagascar (UTC+3).</p></div><Button variant='outline-secondary' disabled={loading} onClick={refresh}>Actualiser</Button></div>
    <Form onSubmit={apply} className='activity-filters'>
      <div><Form.Label htmlFor='activity-period'>Période</Form.Label><Form.Select id='activity-period' value={mode} onChange={e => setMode(e.target.value)}><option value='48h'>Les 48 dernières heures</option><option value='custom'>Relève / période personnalisée</option></Form.Select></div>
      {mode === 'custom' && <><div><Form.Label htmlFor='activity-from'>Début (Madagascar)</Form.Label><Form.Control id='activity-from' type='datetime-local' step='1' required value={from} onChange={e => setFrom(e.target.value)} /></div><div><Form.Label htmlFor='activity-until'>Fin (Madagascar)</Form.Label><Form.Control id='activity-until' type='datetime-local' step='1' required value={until} onChange={e => setUntil(e.target.value)} /></div></>}
      <div><Form.Label htmlFor='activity-operator'>Utilisateur</Form.Label><Form.Select id='activity-operator' value={operator} onChange={e => setOperator(e.target.value)}><option value=''>Tous les utilisateurs</option>{result?.operators.map(user => <option value={user.id} key={user.id}>{user.email}</option>)}</Form.Select></div>
      <div><Form.Label htmlFor='activity-module'>Module</Form.Label><Form.Select id='activity-module' value={module} onChange={e => setModule(e.target.value)}><option value=''>Tous les modules</option>{['CTM', 'SK239', 'Synchronic'].map(name => <option key={name}>{name}</option>)}</Form.Select></div>
      <Button type='submit' disabled={loading}>Afficher</Button>
    </Form>
    {error && <Alert variant='danger' className='mt-3'>{error}</Alert>}
    {loading && <p role='status' className='mt-3'><Spinner size='sm' /> Chargement de l’historique…</p>}
    {result && <><p className='section-subtitle my-3'>{result.total} action(s) du <strong>{activityDateTime(result.from)}</strong> au <strong>{activityDateTime(result.until)}</strong>. Les plus récentes en premier.</p><div className='history-table-wrap' aria-busy={loading}><table className='table table-hover history-table'><thead><tr><th>Date et heure (UTC+3)</th><th>Utilisateur</th><th>Module</th><th>Action</th><th>Détails</th></tr></thead><tbody>{result.events.map(event => <tr key={event.id}><td className='activity-timestamp'><time dateTime={event.occurred_at}>{activityDateTime(event.occurred_at)}</time></td><td>{event.user_email}</td><td>{event.module}</td><td>{activityLabels[event.action] || event.action}</td><td>{event.details}</td></tr>)}{!result.events.length && <tr><td colSpan='5' className='empty-state'>Aucune action enregistrée pendant cette période.</td></tr>}</tbody></table></div>{result.total > 100 && <div className='d-flex align-items-center gap-3 mt-3'><Button disabled={loading || result.page <= 1} onClick={() => startLoad({ ...filters.current, from: result.from, until: result.until, page: result.page - 1 })}>Précédent</Button><span>{result.page} / {Math.ceil(result.total / 100)}</span><Button disabled={loading || result.page * 100 >= result.total} onClick={() => startLoad({ ...filters.current, from: result.from, until: result.until, page: result.page + 1 })}>Suivant</Button></div>}</>}
    <p className='section-subtitle mt-3 mb-0'>L’historique commence à l’activation de cette fonction. Les actions passées ne peuvent pas être reconstituées. Un export préparé ne confirme pas son envoi par mail.</p>
  </section>
}
