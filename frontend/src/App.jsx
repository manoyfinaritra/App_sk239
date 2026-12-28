// ============================================================
// App.jsx
// Fichier principal de l'application CTM.
//
// Il gère :
//   1. La connexion / déconnexion de l'utilisateur
//   2. Le thème clair / sombre
//   3. Le choix du module (SK239, Synchronic, Hikvision, Paramètres)
//   4. L'affichage du bon composant selon le module choisi
//
// Pour un débutant : lisez les commentaires en gras (// ⭐ ...)
// ============================================================

// --- Les imports : on récupère les outils dont on a besoin ---
import { useEffect, useState } from 'react'

// Composants React-Bootstrap pour l'affichage
import { Alert, Container } from 'react-bootstrap'
import Spinner from 'react-bootstrap/Spinner'

// Nos composants maison
import Menu from './components/Menu'
import Administration from './components/Administration'
import Settings from './components/Settings'
import MainLayout from './components/Layout/MainLayout'
import Synchronic from './components/Synchronic/Synchronic'
import Sk239Import from './components/Sk239/Sk239Import'
import Login from '../Login'
import Api from './components/Api'

// Outils
import { isAdministrator } from './services/permissions'
import { logActivity } from './services/activity'
import Swal from 'sweetalert2'

// Styles
import './App.css'
import './dashboard.css'


// ============================================================
// ⭐ LE COMPOSANT PRINCIPAL
// ============================================================
function App() {

  // ----------------------------------------------------------
  // 1. LES ÉTATS (useState) : ce sont les "mémoires" de l'app
  // ----------------------------------------------------------

  // Thème : 'light' ou 'dark'.
  // On lit la valeur sauvegardée dans le navigateur au démarrage.
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('ctm-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  // Message d'activité (affiché en haut comme un avertissement)
  const [activityMessage, setActivityMessage] = useState('')

  // Champs du formulaire de connexion
  const [message, setMessage] = useState("")       // message d'erreur/succès
  const [email, setEmail] = useState("")           // email tapé
  const [motdepasse, setMotdepasse] = useState("") // mot de passe tapé

  // État de chargement
  const [chargement, setChargement] = useState(true)        // au démarrage
  const [loginLoading, setLoginLoading] = useState(false)   // pendant la connexion
  const [savingReport, setSavingReport] = useState(false)   // pendant l'export
  const [deletingReports, setDeletingReports] = useState(false) // pendant la suppression

  // Liste des sites (chargée depuis la base)
  const [sites, setSites] = useState([])

  // Module affiché (par défaut : SK239)
  const [module, setModule] = useState('sk239')

  // Page interne du module SK239 ('report' = import, 'administration' = sites)
  const [page, setPage] = useState('report')

  // Utilisateur connecté (lu dans le navigateur au démarrage)
  const [users, setUsers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || null
    } catch {
      return null
    }
  })

  // Rapports déjà enregistrés en base (affichés dans Menu)
  const [savedReports, setSavedReports] = useState([])


  // ----------------------------------------------------------
  // 2. LES EFFETS (useEffect) : actions automatiques
  // ----------------------------------------------------------

  // ⭐ Applique le thème quand il change
  useEffect(() => {
    document.body.classList.toggle('theme-light', theme === 'light')
    document.documentElement.dataset.bsTheme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('ctm-theme', theme)
    } catch {
      // Si le stockage ne marche pas, on ne fait rien.
    }
  }, [theme])

  // ⭐ Écoute les messages d'activité venant d'autres composants
  useEffect(() => {
    const onStatus = (event) => setActivityMessage(event.detail)
    window.addEventListener('ctm-activity-status', onStatus)
    return () => window.removeEventListener('ctm-activity-status', onStatus)
  }, [])


  // ----------------------------------------------------------
  // 3. LES FONCTIONS UTILITAIRES
  // ----------------------------------------------------------

  // ⭐ Récupère les rapports depuis la base
  const fetchReports = () =>
    Api.get('data.php', { params: { action: 'getReports' } })
      .then((response) => {
        if (response.data.success) {
          setSavedReports(response.data.reports || [])
        } else {
          console.error(response.data.message || 'Impossible de récupérer les rapports.')
        }
      })
      .catch((error) => {
        console.error('Erreur lors de la récupération des rapports :', error)
      })

  // ⭐ Supprime des événements de rapport en base
  const handleDeleteReportEvents = async (eventsToDelete) => {
    // On garde uniquement les IDs valides (positifs)
    const ids = (eventsToDelete || [])
      .map((event) => event.dbId ?? event.id)
      .filter((id) => Number.isInteger(id) ? id > 0 : Number(id) > 0)

    if (!ids.length) return

    setDeletingReports(true)
    try {
      const response = await Api.post('data.php', {
        action: 'deleteReportEvents',
        ids
      })
      if (!response.data.success) {
        throw new Error(response.data.message || 'Suppression impossible.')
      }
      await fetchReports()
    } finally {
      setDeletingReports(false)
    }
  }

  // ⭐ Récupère la liste des sites depuis la base
  const fetchSites = () =>
    Api.get('data.php', { params: { action: 'getSites' } })
      .then((response) => {
        if (response.data.success) {
          setSites(response.data.sites)
        } else {
          console.error(response.data.message || 'Impossible de récupérer les sites.')
        }
      })
      .catch((error) => {
        console.error('Erreur lors de la récupération des sites :', error)
      })

  // ⭐ Démarre un nouveau rapport (réinitialise la page)
  const handleNewReport = () => {
    void logActivity('rapport_demarre', 'Nouvel import de rapport CTM.')
    setPage('report')
  }


  // ----------------------------------------------------------
  // 4. CHARGEMENT INITIAL : sites + rapports
  // ----------------------------------------------------------
  useEffect(() => {
    const sitesRequest = fetchSites()
    const reportsRequest = fetchReports()

    // On attend que les deux soient finis (succès OU échec)
    Promise.allSettled([sitesRequest, reportsRequest])
      .finally(() => setChargement(false))

    // Nettoyage (bonne pratique)
    return () => {
      sitesRequest?.catch(() => { })
      reportsRequest?.catch(() => { })
    }
  }, [])


  // ----------------------------------------------------------
  // 5. CONNEXION (formulaire de login)
  // ----------------------------------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoginLoading(true)

    const data = {
      action: "connexion",
      email: email,
      motdepasse: motdepasse
    }

    try {
      const response = await Api.post("data.php", data)
      setMessage(response.data.message)

      if (response.data.success) {
        const user = response.data.user

        // Vérifie que le serveur a bien renvoyé un token valide (64 caractères hex)
        if (!user || !/^[a-f0-9]{64}$/.test(user.token || '')) {
          throw new Error('Le serveur n’a pas renvoyé de session valide. Vérifiez que le backend local est à jour.')
        }

        // On enregistre l'utilisateur dans le navigateur
        localStorage.setItem("user", JSON.stringify(user))
        setUsers(user)

        // On vide les champs
        setEmail("")
        setMotdepasse("")
      }
    } catch (error) {
      setMessage(
        error.response?.data?.message ||
        error.message ||
        "Erreur de connexion au serveur"
      )
    } finally {
      setLoginLoading(false)
    }
  }


  // ----------------------------------------------------------
  // 6. DÉCONNEXION
  // ----------------------------------------------------------
  const handleLogout = () => {
    Swal.fire({
      title: "Déconnexion ?",
      text: "Vous êtes sûr de vouloir vous déconnecter ?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      cancelButtonText: "Non",
      confirmButtonText: "Oui"
    }).then(async (result) => {
      if (result.isConfirmed) {

        if (users.token) {
          try {
            await Api.post('data.php', { action: 'deconnexion' })
          } catch (error) {
            if (error.response?.status !== 401) {
              setEmail("")
              setMotdepasse("")
              Swal.fire({
                icon: 'error',
                title: 'Déconnexion non enregistrée',
                text: 'Vérifiez la connexion au serveur puis réessayez.'
              })
              return
            }
          }
        }

        localStorage.removeItem("user")
        setUsers(null)
        setMessage("")
        setEmail("")
        setMotdepasse("")
      }
    })
  }


  // ----------------------------------------------------------
  // 7. AFFICHAGE : ÉCRAN DE CHARGEMENT
  // ----------------------------------------------------------
  if (chargement) {
    return (
      <div style={{ height: "100vh", display: "flex", justifyContent: "center", alignItems: "center" }}>
        <Spinner animation="border" variant="danger" />
      </div>
    )
  }


  // ----------------------------------------------------------
  // 8. AFFICHAGE : ÉCRAN DE CONNEXION
  // ----------------------------------------------------------
  if (users === null) {
    return (
      <Login
        motdepasse={motdepasse}
        setMotdepasse={setMotdepasse}
        email={email}
        setEmail={setEmail}
        handleSubmit={handleSubmit}
        message={message}
        loginLoading={loginLoading}
      />
    )
  }


  // ----------------------------------------------------------
  // 9. AFFICHAGE : APPLICATION PRINCIPALE
  // ----------------------------------------------------------
  return (
    <MainLayout
      module={module}
      setModule={setModule}
      theme={theme}
      setTheme={setTheme}
      users={users}
      handleLogout={handleLogout}
    >

      {/* --- Message d'activité / avertissement en haut --- */}
      {(activityMessage || !users.token) && (
        <Alert
          variant='warning'
          dismissible={!!activityMessage}
          onClose={() => setActivityMessage('')}
        >
          {activityMessage || 'Reconnectez-vous une fois pour activer l’identification de vos actions dans l’historique partagé.'}
        </Alert>
      )}

      {/* --- Module PARAMÈTRES --- */}
      {module === 'settings' && (
        <Settings
          currentUser={users}
          onSessionUpdated={(user) => {
            localStorage.setItem('user', JSON.stringify(user))
            setUsers(user)
          }}
        />
      )}

      {/* --- Module SK239 --- */}
      <div hidden={module !== 'sk239'}>

        {/* Barre de menu du module SK239 */}
        <Menu
          theme={theme}
          setTheme={setTheme}
          onNewReport={handleNewReport}
          reports={savedReports}
          onDeleteReportEvents={handleDeleteReportEvents}
          onRefreshReports={fetchReports}
          users={users}
          handleLogout={handleLogout}
          page={page}
          canManageSites={isAdministrator(users)}
          onShowAdministration={() => {
            if (isAdministrator(users)) setPage('administration')
          }}
          isDeletingReports={deletingReports}
          isSavingReport={savingReport}
        />

        {/* Contenu principal de SK239 */}
        <section className='app-shell p-2 p-md-4'>
          <Container fluid className='app-panel rounded-4 p-2 p-md-3'>

            {/* Si page = administration ET que l'utilisateur est admin → Admin */}
            {/* Sinon → le nouvel import NDJSON */}
            {page === 'administration' && isAdministrator(users) ? (
              <Administration onSitesChanged={fetchSites} />
            ) : (
              <Sk239Import sites={sites} />
            )}

          </Container>
        </section>
      </div>

      {/* --- Module SYNCHRONIC --- */}
      <div hidden={module !== 'synchronic'}>
        <Synchronic />
      </div>

      {/* --- Module HIKVISION (en préparation) --- */}
      {module === 'hikvision' && (
        <section className='section-card coming-soon'>
          <i className='bi bi-camera-video' />
          <h2 className='h4'>Module Hikvision — Disponible prochainement</h2>
        </section>
      )}

    </MainLayout>
  )
}

export default App