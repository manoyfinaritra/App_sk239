import { useEffect, useState } from 'react'
import { Alert, Button, Form, Spinner } from 'react-bootstrap'
import Api from './Api'
import PasswordDialog from './PasswordDialog'
import { isAdministrator } from '../services/permissions'

export default function Users({ currentUser, onSessionUpdated }) {
  const admin = isAdministrator(currentUser)
  const [dialog, setDialog] = useState(null)
  const [users, setUsers] = useState([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Api.get('data.php', { params: { action: 'getUsers' }, signal: controller.signal })
      .then(response => {
        if (!response.data.success) throw new Error(response.data.message)
        if (!controller.signal.aborted) setUsers(response.data.users)
      })
      .catch(err => { if (!controller.signal.aborted) setListError(err.response?.data?.message || 'Impossible de charger les utilisateurs.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setError(''); setSuccess('')
    if (password !== confirmation) { setError('Les mots de passe ne correspondent pas.'); return }
    if ([...password].length < 8 || new TextEncoder().encode(password).length > 72 || !password.trim()) {
      setError('Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.'); return
    }
    setSaving(true)
    try {
      const response = await Api.post('data.php', { action: 'addUser', email: email.trim(), motdepasse: password, confirmation })
      if (!response.data.success) throw new Error(response.data.message)
      setUsers(previous => [...previous, response.data.user].sort((a, b) => a.email.localeCompare(b.email)))
      setSuccess(`Le compte ${response.data.user.email} a été créé. L’utilisateur peut maintenant se connecter.`)
      setEmail(''); setPassword(''); setConfirmation(''); setVisible(false)
    } catch (err) { setError(err.response?.data?.message || err.message || 'Impossible de créer cet utilisateur.') }
    finally { setSaving(false) }
  }

  function actionSuccess(response) {
    if (response.user) onSessionUpdated(response.user)
    if (dialog.action === 'deleteUser') setUsers(previous => previous.filter(user => Number(user.id) !== Number(dialog.id)))
    setSuccess(response.message)
    setDialog(null)
  }

  return <><div className='section-card mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3'><div><h2 className='h5 mb-1'>Mon compte</h2><span>{currentUser.email}</span></div><Button onClick={() => { setSuccess(''); setDialog({ action: 'changePassword', ...currentUser }) }}>Changer mon mot de passe</Button></div>
  <div className='users-grid'>
    <section className='section-card'><h2 className='h5'>Ajouter un utilisateur</h2><p className='section-subtitle'>Créez un compte individuel pour identifier les interventions de chaque opérateur.</p>
      {error && <Alert variant='danger'>{error}</Alert>}{success && <Alert variant='success' role='status'>{success}</Alert>}
      <Form onSubmit={submit}><fieldset disabled={saving}>
        <Form.Group className='mb-3'><Form.Label htmlFor='new-user-email'>Adresse e-mail</Form.Label><Form.Control id='new-user-email' type='email' autoComplete='off' maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required /></Form.Group>
        <Form.Group className='mb-3'><Form.Label htmlFor='new-user-password'>Mot de passe</Form.Label><Form.Control id='new-user-password' type={visible ? 'text' : 'password'} autoComplete='new-password' minLength={8} value={password} onChange={e => setPassword(e.target.value)} aria-describedby='new-password-help' required /><Form.Text id='new-password-help' className='text-secondary'>Au moins 8 caractères. Vous pouvez utiliser une phrase de passe.</Form.Text></Form.Group>
        <Form.Group className='mb-3'><Form.Label htmlFor='new-user-confirm'>Confirmer le mot de passe</Form.Label><Form.Control id='new-user-confirm' type={visible ? 'text' : 'password'} autoComplete='new-password' value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></Form.Group>
        <Form.Check id='new-user-visible' className='mb-3' label='Afficher les mots de passe' checked={visible} onChange={e => setVisible(e.target.checked)} />
        <Button type='submit' disabled={saving || loading}>{saving ? <><Spinner size='sm' className='me-2' />Création…</> : 'Créer l’utilisateur'}</Button>
      </fieldset></Form>
    </section>
    <section className='section-card'><h2 className='h5'>Utilisateurs {loading ? '' : `(${users.length})`}</h2>
      {listError && <Alert variant='danger'>{listError}</Alert>}
      {loading ? <p role='status'><Spinner size='sm' /> Chargement…</p> : <div className='history-table-wrap'><table className='table table-hover'><thead><tr><th>Adresse e-mail</th><th>Compte</th>{admin && <th>Actions</th>}</tr></thead><tbody>{users.map(user => <tr key={user.id}><td>{user.email}</td><td>{Number(user.id) === Number(currentUser.id) ? 'Votre compte' : isAdministrator(user) ? 'Administrateur' : 'Opérateur'}</td>{admin && <td>{!isAdministrator(user) && <div className='d-flex flex-wrap gap-2'><Button size='sm' variant='outline-secondary' onClick={() => { setSuccess(''); setDialog({ action: 'resetPassword', ...user }) }}>Réinitialiser</Button><Button size='sm' variant='outline-danger' onClick={() => { setSuccess(''); setDialog({ action: 'deleteUser', ...user }) }}>Supprimer</Button></div>}</td>}</tr>)}{!users.length && !listError && <tr><td colSpan='2'>Aucun utilisateur.</td></tr>}</tbody></table></div>}
    </section>
  </div>{dialog && <PasswordDialog target={dialog} onClose={() => setDialog(null)} onSuccess={actionSuccess} />}</>
}
