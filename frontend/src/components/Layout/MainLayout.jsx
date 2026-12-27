// ============================================================
// MainLayout.jsx
// Composant principal qui entoure toutes les pages :
// - Barre latérale de navigation (sidebar)
// - En-tête (header) avec le titre, le thème, l'utilisateur
// - Zone de contenu où l'on affiche la page demandée
// ============================================================

import { useState } from 'react'
import { Offcanvas } from 'react-bootstrap'


// ------------------------------------------------------------
// 1. Liste des modules disponibles dans la barre latérale
//    Chaque module = { id, icon, titre }
// ------------------------------------------------------------
const MODULES = [
  { id: 'sk239',      icon: 'file-earmark-plus', titre: 'SK239'       },
  { id: 'synchronic', icon: 'clock-history',     titre: 'Synchronic'  },
  { id: 'hikvision',  icon: 'camera-video',      titre: 'Hikvision'   },
  { id: 'settings',   icon: 'gear',              titre: 'Paramètres'  },
]


// ------------------------------------------------------------
// 2. Sous-titres affichés sous le titre de chaque module
// ------------------------------------------------------------
const DESCRIPTIONS_MODULES = {
  sk239:      'Gestion des rapports d’alarmes',
  synchronic: 'Importation et gestion des historiques d’événements',
  settings:   'Historique d’activité et gestion des utilisateurs',
  hikvision:  'Vidéosurveillance',
}

// Description par défaut si le module n'est pas reconnu
const DESCRIPTION_PAR_DEFAUT = 'Vidéosurveillance'


// ------------------------------------------------------------
// 3. Petite fonction utilitaire : trouver un module par son id
// ------------------------------------------------------------
function trouverModule(id) {
  return MODULES.find((m) => m.id === id)
}


// ------------------------------------------------------------
// 4. Le composant principal
// ------------------------------------------------------------
export default function MainLayout({
  module,          // id du module actuellement affiché
  setModule,       // fonction pour changer de module
  theme,           // 'light' ou 'dark'
  setTheme,        // fonction pour changer de thème
  users,           // infos de l'utilisateur connecté
  handleLogout,    // fonction appelée pour se déconnecter
  children,        // contenu de la page (fourni par le parent)
}) {

  // --- États internes ---------------------------------------
  const [menuMobileOuvert, setMenuMobileOuvert] = useState(false)
  const [sidebarRepliee, setSidebarRepliee]     = useState(false)

  // --- Informations sur le module courant ------------------
  const moduleCourant     = trouverModule(module)
  const titreModule       = moduleCourant ? moduleCourant.titre : ''
  const descriptionModule = DESCRIPTIONS_MODULES[module] || DESCRIPTION_PAR_DEFAUT

  // --- Basculer entre thème clair et sombre ---------------
  function basculerTheme() {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }

  // --- Gérer le clic sur un bouton de module ---------------
  function choisirModule(id) {
    setModule(id)
    setMenuMobileOuvert(false) // referme le menu mobile après le clic
  }


  // --------------------------------------------------------
  // 5. La navigation (réutilisée sur desktop ET sur mobile)
  // --------------------------------------------------------
  const navigation = (
    <>
      {/* En-tête de la sidebar : logo + nom */}
      <div className="ctm-brand">
        <i className="bi bi-shield-check" />
        <div>
          CTM
          <small>Centre de télésurveillance</small>
        </div>
      </div>

      {/* Liste des boutons de modules */}
      <nav aria-label="Modules CTM">
        {MODULES.map(({ id, icon, titre }) => {
          const estActif = module === id
          return (
            <button
              key={id}
              className={estActif ? 'active' : ''}
              aria-current={estActif ? 'page' : undefined}
              onClick={() => choisirModule(id)}
            >
              <i className={`bi bi-${icon}`} />
              <span>{titre}</span>
            </button>
          )
        })}
      </nav>

      {/* Pied de la sidebar */}
      <small className="ctm-sidebar-foot">Plateforme de télésurveillance</small>
    </>
  )


  // --------------------------------------------------------
  // 6. Rendu du composant
  // --------------------------------------------------------
  return (
    <div className={`ctm-layout ${sidebarRepliee ? 'is-collapsed' : ''}`}>

      {/* --- Barre latérale (desktop) --- */}
      <aside className="ctm-sidebar">
        {navigation}
      </aside>

      {/* --- Panneau coulissant (mobile) --- */}
      <Offcanvas
        className="ctm-mobile-nav"
        show={menuMobileOuvert}
        onHide={() => setMenuMobileOuvert(false)}
      >
        <Offcanvas.Header closeButton closeVariant="white">
          <Offcanvas.Title>Navigation CTM</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          {navigation}
        </Offcanvas.Body>
      </Offcanvas>

      {/* --- Zone principale --- */}
      <div className="ctm-main">

        {/* --- En-tête --- */}
        <header className="ctm-header">

          {/* Bouton pour replier la sidebar (visible sur desktop) */}
          <button
            className="header-icon desktop-toggle"
            aria-label="Replier la navigation"
            onClick={() => setSidebarRepliee(!sidebarRepliee)}
          >
            <i className="bi bi-list" />
          </button>

          {/* Bouton pour ouvrir le menu (visible sur mobile) */}
          <button
            className="header-icon mobile-toggle"
            aria-label="Ouvrir la navigation"
            onClick={() => setMenuMobileOuvert(true)}
          >
            <i className="bi bi-list" />
          </button>

          {/* Titre du module courant */}
          <strong>{titreModule}</strong>

          {/* Zone utilisateur : thème, nom, déconnexion */}
          <div className="header-user">

            <button
              className="header-icon"
              aria-label={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}
              title={theme === 'light' ? 'Activer le mode sombre' : 'Activer le mode clair'}
              aria-pressed={theme === 'dark'}
              onClick={basculerTheme}
            >
              <i className={`bi bi-${theme === 'light' ? 'moon' : 'sun'}`} />
            </button>

            <span title={users.email}>
              {users.nom || users.name || users.email}
            </span>

            <button
              className="header-icon"
              aria-label="Se déconnecter"
              onClick={handleLogout}
            >
              <i className="bi bi-box-arrow-right" />
            </button>

          </div>
        </header>

        {/* --- Contenu de la page --- */}
        <main className="ctm-content">
          <div className="page-heading">
            <h1>{titreModule}</h1>
            <p>{descriptionModule}</p>
          </div>
          {children}
        </main>

      </div>
    </div>
  )
}