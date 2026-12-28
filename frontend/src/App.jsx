import { useEffect, useMemo, useState } from 'react'
import Formulaire from './components/Form'
import { Alert, Container } from 'react-bootstrap'
import Titre from './components/Titre'
import Liste from './components/Liste'
import Menu from './components/Menu'
import Administration from './components/Administration'
import './App.css'
import './dashboard.css'
import { sk239Signal } from './services/sk239Codes'
import { isAdministrator } from './services/permissions'
import Settings from './components/Settings'
import MainLayout from './components/Layout/MainLayout'
import ScheduleControl from './components/Schedule/ScheduleControl'
import Synchronic from './components/Synchronic/Synchronic'
import Login from '../Login'
import Api from './components/Api'
import { logActivity } from './services/activity'
import Spinner from 'react-bootstrap/Spinner';
import Swal from 'sweetalert2'

function App() {

  const [stock_detecteur, setStockdetecteur] = useState("")
  const [stock_sites, setStocksite] = useState("")
  const [rapportLe, setRapportLe] = useState("")
  const [allStock, setAllstock] = useState([])
  const [titre_export, setTitreExport] = useState("Rapport")
  const [isFinish, setIsfinish] = useState(false)
  const [isEdit, setIsEdit] = useState(false)
  const [idModif, setIdModfi] = useState(null)
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('ctm-theme') === 'dark' ? 'dark' : 'light' }
    catch { return 'light' }
  })
  const [activityMessage, setActivityMessage] = useState('')
  const [message, setMessage] = useState("")
  const [email, setEmail] = useState("")
  const [motdepasse, setMotdepasse] = useState("")
  const [chargement, setChargement] = useState(true)
  const [loginLoading, setLoginLoading] = useState(false)
  const [savingReport, setSavingReport] = useState(false)
  const [deletingReports, setDeletingReports] = useState(false)
  const [synchronicEvents, setSynchronicEvents] = useState([])
  const [sites, setSites] = useState([])
  const [module, setModule] = useState('sk239')
  const [page, setPage] = useState('report')
  const [users, setUsers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || null
    } catch {
      return null
    }
  })
  // Événements de rapports stockés en base (table `rapport`), 1 ligne = 1 alarme exportée.
  const [savedReports, setSavedReports] = useState([])

  useEffect(() => {
    document.body.classList.toggle('theme-light', theme === 'light')
    // Sur la racine pour inclure les modales et Offcanvas rendus hors du layout.
    document.documentElement.dataset.bsTheme = theme
    document.documentElement.style.colorScheme = theme
    try { localStorage.setItem('ctm-theme', theme) } catch { /* Stockage indisponible. */ }
  }, [theme])

  useEffect(() => {
    const onStatus = event => setActivityMessage(event.detail)
    window.addEventListener('ctm-activity-status', onStatus)
    return () => window.removeEventListener('ctm-activity-status', onStatus)
  }, [])

  const fetchReports = () => Api.get('data.php', { params: { action: 'getReports' } })
    .then((response) => {
      if (response.data.success) setSavedReports(response.data.reports || [])
      else console.error(response.data.message || 'Impossible de récupérer les rapports.')
    })
    .catch((error) => console.error('Erreur lors de la récupération des rapports :', error))

  const handleReportExport = async (report) => {
    setSavingReport(true)
    try {
      const response = await Api.post('data.php', {
        action: 'saveReport',
        titre: report.titre || report.title || 'Rapport',
        date_rapport: report.date_rapport || report.reportDate || '',
        rows: report.rows || [],
      })
      if (!response.data.success) throw new Error(response.data.message || 'Enregistrement du rapport impossible.')
      await fetchReports()
    } finally {
      setSavingReport(false)
    }
  }

  const handleDeleteReportEvents = async (eventsToDelete) => {
    const ids = (eventsToDelete || []).map((event) => event.dbId ?? event.id).filter((id) => Number.isInteger(id) ? id > 0 : Number(id) > 0)
    if (!ids.length) return
    setDeletingReports(true)
    try {
      const response = await Api.post('data.php', { action: 'deleteReportEvents', ids })
      if (!response.data.success) throw new Error(response.data.message || 'Suppression impossible.')
      await fetchReports()
    } finally {
      setDeletingReports(false)
    }
  }

  const handleNewReport = () => {
    void logActivity('rapport_demarre', `Nouveau brouillon de rapport CTM. ${allStock.length} alarme(s) dans le brouillon précédent.`)
    setPage('report')
    setStockdetecteur('')
    setStocksite('')
    setRapportLe('')
    setAllstock([])
    setTitreExport('Rapport')
    setIsfinish(false)
    setIsEdit(false)
    setIdModfi(null)
  }

  const nom_detecteur = [
    {
      lettre: {
        code: ["c", "b"],
        fonction: ["arme", "disarme"]
      },
      numeros: [1, 2, 3, 4, 5, 6, 7, 8, 9]
    }
  ]

  // Les sites sont chargés depuis la base afin que toute modification faite
  // dans Administration soit utilisable immédiatement dans le formulaire.
  const fetchSites = () => Api.get('data.php', { params: { action: 'getSites' } })
    .then((response) => {
      if (response.data.success) setSites(response.data.sites)
      else console.error(response.data.message || 'Impossible de récupérer les sites.')
    })
    .catch((error) => console.error('Erreur lors de la récupération des sites :', error))

  useEffect(() => {
    const sitesRequest = fetchSites()
    const reportsRequest = fetchReports()
    Promise.allSettled([sitesRequest, reportsRequest]).finally(() => setChargement(false))
    return () => {
      sitesRequest?.catch(() => {})
      reportsRequest?.catch(() => {})
    }
  }, [])

 /* const sites = [
    { acct: 311, nom: "BRED BANQUE ANDRAHARO", numeros: "+261321174395", da: "Mme LINA", sa: "", ccl: "Mme ARISOA" },
    { acct: 318, nom: "BRED BANQUE  BYPASS", numeros: "+261321174243", da: "Mr LEO", sa: "Mr ROJO", ccl: "" },
    { acct: 329, nom: "BRED BANQUE  ANTSIRABE ", numeros: "+261320329862", da: "Mr CHRISTIAN", sa: "Mr DINA", ccl: "" },
    { acct: 314, nom: "GAB BRED BANQUE TANA WATERFRONT", numeros: "+261321174418", da: "", sa: "", ccl: "" },
    { acct: 315, nom: "GAB BRED BANQUE ANDRANOTAPAHANA ", numeros: "+261321174246", da: "", sa: "", ccl: "" },
    { acct: 313, nom: "BRED BANQUE  LA CITY IVANDRY ", numeros: "+261321174397", da: "Mr LALAINA", sa: "Mr HERILANTO", ccl: "Mr FINARITRA" },
    { acct: 316, nom: "BRED BANQUE  ILAFY", numeros: "+261321174244", da: "Mme MICHELLE", sa: "Mr NOELY", ccl: "" },
    { acct: 300, nom: "GAB BRED BANQUE  MAHAZO", numeros: "+261321174141", da: "", sa: "", ccl: "" },
    { acct: 305, nom: "BRED BANQUE  AMBATONDRAZAKA", numeros: "+261321174220", da: "Mr ANDRIANINA", sa: "Mr RIVO", ccl: "Mr LALA" },
    { acct: 317, nom: "BRED BANQUE  ANOSIALA", numeros: "+261321174245", da: "Mme MBOLA", sa: "Mme VOAHANGY", ccl: "" },
    { acct: 333, nom: "BRED BANQUE  MANJAKANDRIANA", numeros: "+261321174249", da: "Mme FITIA", sa: "Mme FITIA", ccl: "Mme FITIA" },
    { acct: 306, nom: "GAB BRED BANQUE  ANTSAHAVOLA", numeros: "+261321174121", da: "", sa: "", ccl: "" },
    { acct: 312, nom: "GAB BRED BANQUE   DZAMANDZAR", numeros: "+261321174443", da: "", sa: "", ccl: "" },
    { acct: 309, nom: "GAB BRED BANQUE  MALAZA ", numeros: "+261321174431", da: "", sa: "", ccl: "" },
    { acct: 320, nom: "GAB BRED BANQUE SAINTE MARIE", numeros: "+261321174247", da: "", sa: "", ccl: "" },
    { acct: 302, nom: "BRED BANQUE AMBANJA", numeros: "+261321174169", da: "Mme JUDY", sa: "Mr ASSANY", ccl: "" }
  ] */

  // Calculer les responsables de chaque détecteur
  const responsables = useMemo(() => {

    return allStock.map((e) => {

      let responsable = ""
      //zone chiffres
      if (e.detct[0] == 1) {
        responsable = "DETECTEUR D'OUVERTURE"
      }
      if (e.detct[0] == 2 || e.detct[0] == 3 || e.detct[0] == 4 || e.detct[0] == 5 || e.detct[0] == 6) {
        responsable = "DETECTEUR DE MOUVEMENT"
      }


      if (e.detct[0] == 7) {
        responsable = "BOUTON DE PANIQUE"
      }
      if (e.detct[0] == 8) {
        responsable = "BRISE GLACE"
      } //zone chiffres

      const signal = sk239Signal(e.detct, e.nom)
      if (signal) {
        const name = signal.role ? e[signal.role.toLowerCase()] || signal.role : ''
        const action = signal.kind === 'opening' ? 'DISARM ZONE' : 'ARM ZONE'
        const zone = signal.zone === 'Porte principale' ? 'PR' : signal.zone === 'Coffre' ? 'COFFRE' : 'GAB'
        responsable = [name, action, zone].filter(Boolean).join(' ')
      }

      return responsable.trim()

    })

  }, [allStock])


  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoginLoading(true)
    const data = {
      action: "connexion",
      email: email,
      motdepasse: motdepasse
    };

    try {


      const response = await Api.post("data.php", data);

      setMessage(response.data.message);

      if (response.data.success) {

        // Récupérer l'utilisateur envoyé par PHP
        const user = response.data.user;
        if (!user || !/^[a-f0-9]{64}$/.test(user.token || '')) {
          throw new Error('Le serveur n’a pas renvoyé de session valide. Vérifiez que le backend local est à jour.');
        }

        // Enregistrer l'utilisateur dans localStorage
        localStorage.setItem("user", JSON.stringify(user));

        // Mettre à jour le state immédiatement
        setUsers(user);

        // Nettoyer les champs
        setEmail("");
        setMotdepasse("");
      }else{
         setMessage(response.data.message);
      }

    } catch (error) {
      setMessage(
        error.response?.data?.message ||
        error.message || "Erreur de connexion au serveur"
      );

    } finally {
      setLoginLoading(false);
    }
  };


  const handleLogout = () => {
    Swal.fire({
      title: "Déconnexion?",
      text: "Vous étes sur de vouloir deconnecter",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      cancelButtonText: "Non",
      confirmButtonText: "Oui"
    }).then(async (result) => {
      if (result.isConfirmed) {

        if (users.token) {
          try { await Api.post('data.php', { action: 'deconnexion' }) }
          catch (error) {
            if (error.response?.status !== 401) {
              Swal.fire({ icon: 'error', title: 'Déconnexion non enregistrée', text: 'Vérifiez la connexion au serveur puis réessayez.' })
              return
            }
          }
        }
        localStorage.removeItem("user");
        setUsers(null);
        setSynchronicEvents([]);
        setMessage("")
      }
    })








  };


  if (chargement) {
    return (<div style={{ height: "100vh", display: "flex", justifyContent: "center", alignItems: "center" }}>
      <Spinner animation="border" variant="danger" />
    </div>)
  }


  if (users === null) {
    return (
      <>
        <Login
          motdepasse={motdepasse}
          setMotdepasse={setMotdepasse}
          email={email}
          setEmail={setEmail}
          handleSubmit={handleSubmit}
          message={message}
          loginLoading={loginLoading}
        />
      </>
    )
  }



  return (
    <MainLayout module={module} setModule={setModule} theme={theme} setTheme={setTheme} users={users} handleLogout={handleLogout}>
      {(activityMessage || !users.token) && <Alert variant='warning' dismissible={!!activityMessage} onClose={() => setActivityMessage('')}>{activityMessage || 'Reconnectez-vous une fois pour activer l’identification de vos actions dans l’historique partagé.'}</Alert>}
      {module === 'settings' && <Settings currentUser={users} onSessionUpdated={user => { localStorage.setItem('user', JSON.stringify(user)); setUsers(user) }} />}
      <div hidden={module !== 'sk239'}>
      <Menu theme={theme}
        setTheme={setTheme}
        onNewReport={handleNewReport}
        reports={savedReports}
        onDeleteReportEvents={handleDeleteReportEvents}
        onRefreshReports={fetchReports}
        users={users}
        handleLogout={handleLogout}
        page={page}
        canManageSites={isAdministrator(users)}
        onShowAdministration={() => { if (isAdministrator(users)) setPage('administration') }}
        isDeletingReports={deletingReports}
        isSavingReport={savingReport}
      />
      <section className='app-shell p-2 p-md-4'>
        <Container fluid className='app-panel rounded-4 p-2 p-md-3'>

          {page === 'administration' && isAdministrator(users) ? (
            <Administration onSitesChanged={fetchSites} />
          ) : <>

          <div className='sk-report-grid'><div><Titre
            rapportLe={rapportLe}
            setRapportLe={setRapportLe}
          />

          <Formulaire
            sites={sites}
            nom_detecteur={nom_detecteur}
            stock_detecteur={stock_detecteur}
            setStockdetecteur={setStockdetecteur}
            stock_sites={stock_sites}
            setStocksite={setStocksite}
            setAllstock={setAllstock}
            rapportLe={rapportLe}
            setTitreExport={setTitreExport}
            isFinish={isFinish}
            setIsfinish={setIsfinish}
            isEdit={isEdit}
            setIsEdit={setIsEdit}
            allStock={allStock}
            idModif={idModif}
          />

          </div><Liste
            allStock={allStock}
            titre_export={titre_export}
            responsables={responsables}
            setStocksite={setStocksite}
            setStockdetecteur={setStockdetecteur}
            setTitreExport={setTitreExport}
            setAllstock={setAllstock}
            setRapportLe={setRapportLe}
            setIsfinish={setIsfinish}
            rapportLe={rapportLe}
            setIsEdit={setIsEdit}
            stock_sites={stock_sites}
            stock_detecteur={stock_detecteur}
            setIdModfi={setIdModfi}
            onReportExport={handleReportExport}
            isSavingReport={savingReport}
          />
          </div></>}

        </Container>
      </section>
      </div>
      <div hidden={module !== 'synchronic'}><Synchronic onEventsChange={setSynchronicEvents} /></div>
      {module === 'schedules' && <ScheduleControl reports={savedReports} sites={sites} synchronicEvents={synchronicEvents} onRefresh={async () => { const response = await Api.get('data.php', { params: { action: 'getReports' } }); if (!response.data.success) throw new Error(response.data.message || 'Impossible d’actualiser les rapports.'); setSavedReports(response.data.reports || []) }} onOpenSynchronic={() => setModule('synchronic')} />}
      {module === 'hikvision' && <section className='section-card coming-soon'><i className='bi bi-camera-video' /><h2 className='h4'>Module Hikvision — Disponible prochainement</h2></section>}
    </MainLayout>
  )
}

export default App
