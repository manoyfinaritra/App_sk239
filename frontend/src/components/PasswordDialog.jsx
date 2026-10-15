import { useState } from 'react'
import { Alert, Button, Form, Modal, Spinner } from 'react-bootstrap'
import Api from './Api'

// Ce composant est monté à chaque ouverture pour effacer les champs à la fermeture.
export default function PasswordDialog({ target, onClose, onSuccess }) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(false)
  const deletion = target.action === 'deleteUser'
  const personal = target.action === 'changePassword'
  const title = deletion ? 'Supprimer un utilisateur' : personal ? 'Changer mon mot de passe' : 'Réinitialiser le mot de passe'

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!deletion && password !== confirmation) { setError('Les mots de passe ne correspondent pas.'); return }
    setBusy(true)
    try {
      const response = await Api.post('data.php', { action: target.action, id: target.id, current_password: current, motdepasse: password, confirmation })
      if (!response.data.success) throw new Error(response.data.message)
      onSuccess(response.data)
    } catch (err) { setError(err.response?.data?.message || err.message || 'Action impossible.') }
    finally { setBusy(false) }
  }

  return <Modal show onHide={busy ? undefined : onClose} backdrop={busy ? 'static' : true} keyboard={!busy} centered scrollable fullscreen='sm-down'>
    <Modal.Header closeButton={!busy}><Modal.Title>{title}</Modal.Title></Modal.Header>
    <Form onSubmit={submit}><Modal.Body>
      <p><strong>{target.email}</strong></p>
      {deletion ? <Alert variant='warning'>Le compte et ses sessions seront supprimés. Son historique d’activité et les rapports seront conservés. Cette action est définitive.</Alert> : <p className='section-subtitle'>{personal ? 'Les autres sessions seront déconnectées. Votre session actuelle sera renouvelée.' : 'Toutes les sessions de cet utilisateur seront déconnectées. Il devra utiliser le nouveau mot de passe.'}</p>}
      {error && <Alert variant='danger'>{error}</Alert>}
      <fieldset disabled={busy}>
        <Form.Group className='mb-3'><Form.Label htmlFor='account-current-password'>Votre mot de passe actuel</Form.Label><Form.Control id='account-current-password' type='password' autoComplete='current-password' value={current} onChange={e => setCurrent(e.target.value)} required /></Form.Group>
        {!deletion && <><Form.Group className='mb-3'><Form.Label htmlFor='account-new-password'>Nouveau mot de passe</Form.Label><Form.Control id='account-new-password' type={visible ? 'text' : 'password'} autoComplete='new-password' minLength={8} value={password} onChange={e => setPassword(e.target.value)} required /><Form.Text className='text-secondary'>Au moins 8 caractères.</Form.Text></Form.Group><Form.Group className='mb-3'><Form.Label htmlFor='account-confirm-password'>Confirmer le nouveau mot de passe</Form.Label><Form.Control id='account-confirm-password' type={visible ? 'text' : 'password'} autoComplete='new-password' value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></Form.Group><Form.Check id='account-password-visible' label='Afficher le nouveau mot de passe' checked={visible} onChange={e => setVisible(e.target.checked)} /></>}
      </fieldset>
    </Modal.Body><Modal.Footer><Button variant='secondary' disabled={busy} onClick={onClose}>Annuler</Button><Button type='submit' variant={deletion ? 'danger' : 'primary'} disabled={busy}>{busy && <Spinner size='sm' className='me-2' />}{deletion ? 'Supprimer définitivement' : 'Enregistrer'}</Button></Modal.Footer></Form>
  </Modal>
}
