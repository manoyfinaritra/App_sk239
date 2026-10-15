# Historique partagé de relève

## Fonctionnement

L’entrée « Historique d’activité » de la navigation affiche les 48 dernières heures. Une période avec dates et heures précises permet de retrouver une relève donnée. Les filtres utilisateur et module sont appliqués côté serveur. Les résultats sont triés par date décroissante puis identifiant, avec 100 actions par page. La pagination conserve la même période ; « Actualiser » recalcule les 48 dernières heures.

Les horodatages sont créés par PHP en UTC, stockés en `DATETIME`, retournés avec le suffixe `Z` puis affichés en heure de Madagascar, à la seconde (UTC+3), indépendamment de l’horloge et du fuseau du navigateur. Les dates des alarmes sont mentionnées séparément dans les détails : elles ne remplacent pas l’heure d’utilisation de l’application.

Les données restent conservées au-delà des 48 h. Aucun effacement automatique ni bouton de suppression du journal n’est ajouté. L’historique antérieur à cette fonction n’est pas reconstitué.

## Actions suivies

- Connexions réussies et déconnexions explicites.
- Ajout, modification et suppression des sites.
- Enregistrement des rapports et suppression de leurs événements.
- Démarrage d’un rapport et ajout, modification ou retrait d’alarmes dans le brouillon.
- Import TXT Synchronic et préparation des exports Excel/ZIP.

Les écritures métier sont journalisées par PHP dans la même transaction que la modification des données. Les brouillons et opérations locales sont déclarés par le navigateur et horodatés à réception : ils ne constituent pas une preuve indépendante du navigateur. Un export préparé ne confirme ni le téléchargement effectif sur le disque ni l’envoi d’un mail. Une fermeture d’onglet n’est pas assimilée à une déconnexion explicite. Les erreurs et simples changements de page ne sont pas enregistrés.

## Installation et identification

`backend/activity.php` crée automatiquement deux nouvelles tables MySQL `activity_log` et `activity_sessions` lors du premier appel à l’API mise à jour. Le compte MySQL doit disposer du droit `CREATE TABLE`. Les tables métier existantes ne sont pas modifiées. Cette modification de code ne déploie rien sur le serveur distant.

Chaque opérateur doit se reconnecter une fois après mise à jour et utiliser son propre compte existant. La connexion renvoie un jeton aléatoire transmis par Axios dans l’en-tête Authorization ; seul son hachage est stocké en base. Il expire après sept jours et est révoqué à la déconnexion. Les nouvelles routes de consultation et de déclaration du journal exigent ce jeton ; les identifiants utilisateur et dates envoyés dans une déclaration locale sont ignorés.

Les anciennes écritures de rapports sans jeton restent compatibles et sont marquées « Utilisateur non identifié (ancienne session) » ; la page affiche une invitation à se reconnecter. Un jeton fourni mais invalide/expiré est refusé pour les écritures. L’identification existante de l’application n’a pas été remplacée pour les anciennes routes de lecture.

En cas d’échec du journal pour une action locale, un avertissement visible indique que l’action n’a pas été enregistrée. Pour une écriture métier, la transaction est annulée afin de ne pas valider une modification sans trace. Aucun mot de passe, jeton ou contenu TXT complet n’est enregistré dans le journal.

## Vérifications

- `cd frontend && npm test` : tests Synchronic et conversions des dates de relève, y compris les secondes et passages de minuit.
- `cd frontend && npm run lint` et `npm run build`.
- `/opt/lampp/bin/php backend/tests/activity_test.php` : identité vérifiée, jetons hachés/révoqués, filtre de 48 h, tri, pagination, validation et journalisation.
- `python3 backend/tests/api_activity_test.py` : routes réelles de connexion, CRUD des sites, rapports, journal et déconnexion, dans une copie temporaire utilisant SQLite. Le test vérifie aussi le rollback métier lorsque le journal échoue. Aucune base de l’application n’est utilisée.

La syntaxe PHP est vérifiée. L’exécution sur le serveur MySQL cible et le rendu dans un navigateur restent à vérifier ; aucun déploiement ni écriture sur une base réelle n’a été effectué pendant cette intervention.

L’administration des sites exige désormais la session du compte `manoyfinaritra@gmail.com`. Les changements/réinitialisations de mot de passe et suppressions de comptes sont aussi inscrits au journal.
