import Api from '../components/Api'

export const activityLabels = {
  utilisateur_supprime: 'Utilisateur supprimé', motdepasse_modifie: 'Mot de passe changé', motdepasse_reinitialise: 'Mot de passe réinitialisé',
  utilisateur_ajoute: 'Utilisateur ajouté',
  rapport_demarre: 'Nouveau rapport démarré', connexion: 'Connexion', deconnexion: 'Déconnexion',
  site_ajoute: 'Site ajouté', site_modifie: 'Site modifié', site_supprime: 'Site supprimé',
  rapport_enregistre: 'Rapport enregistré', rapports_supprimes: 'Rapports supprimés',
  alarme_ajoutee: 'Alarme ajoutée au brouillon', alarme_modifiee: 'Alarme modifiée dans le brouillon', alarme_retiree: 'Alarme retirée du brouillon',
  import_synchronic: 'TXT importé', export_synchronic: 'Export Synchronic préparé',
  export_sk239: 'Export Excel préparé', export_sites: 'Export par site préparé',
}

// Les actions locales sont déclarées par le navigateur, puis horodatées par le serveur.
// Un échec de journalisation est visible, sans annuler un téléchargement déjà lancé.
export async function logActivity(event, details) {
  try {
    const response = await Api.post('data.php', { action: 'logActivity', event, details })
    if (!response.data.success) throw new Error(response.data.message)
  } catch {
    window.dispatchEvent(new CustomEvent('ctm-activity-status', { detail: 'Une action n’a pas pu être enregistrée dans l’historique. Vérifiez la connexion au serveur ; reconnectez-vous si votre session a expiré.' }))
  }
}
