# Création de comptes

La rubrique **Utilisateurs** de la navigation permet à un utilisateur connecté de consulter les comptes existants et d’en ajouter. Tous les comptes authentifiés peuvent consulter et créer des comptes. Les privilèges de suppression, de réinitialisation des mots de passe d’autrui et d’administration des sites sont réservés à `manoyfinaritra@gmail.com`, vérifié côté serveur depuis l’identité de la session. Aucun champ de rôle ni modification du schéma de `users` n’est ajouté.

Le formulaire demande l’adresse e-mail, le mot de passe et sa confirmation. Les adresses sont normalisées (espaces extérieurs retirés, minuscules), validées et vérifiées contre les comptes existants. La connexion accepte aussi les majuscules/minuscules dans l’adresse. Le mot de passe doit compter au moins huit caractères et au plus 72 octets pour éviter la troncature par bcrypt. Les mots de passe sont hachés avec `password_hash` et validés à la connexion par `password_verify`.

Les routes `getUsers` et `addUser` de `data.php` exigent un jeton de connexion valide. `addUser` exige POST. L’API ne renvoie que les identifiants et e-mails, jamais les hachages. Le compte de l’opérateur qui crée un utilisateur reste connecté. Une création et sa trace d’historique (`utilisateur_ajoute`, module CTM) sont validées dans une seule transaction. En cas d’échec du journal, la création est annulée. Aucun mot de passe n’est inclus dans l’historique.

Le champ email existant est de type TEXT sans index unique. Sur MySQL, les lignes de comptes sont verrouillées pendant la vérification puis l’insertion pour sérialiser les créations via cette API. Les écritures externes à l’API ne sont pas couvertes par ce mécanisme.

L’ancien chemin `backend/users.php` redirige vers le même contrôleur ; il n’insère plus de compte prédéfini. Aucune création de compte réel, aucun envoi de mail et aucun déploiement ne sont effectués par cette modification de code.

Tests : `python3 backend/tests/api_activity_test.py` couvre l’accès sans session, les champs invalides, la confirmation, les mots de passe trop courts/longs, la normalisation, les doublons, le hachage, la connexion du nouveau compte, l’absence de secrets dans les réponses et le journal, ainsi que le rollback si la journalisation échoue. Ces tests utilisent une base SQLite temporaire. La syntaxe PHP, les tests frontend, ESLint et la compilation sont vérifiés. Le rendu navigateur et le verrouillage concurrent sur MySQL réel restent à vérifier.

Compatibilité Apache/XAMPP : Axios transmet le même jeton dans Authorization et X-CTM-Token. PHP lit aussi les en-têtes Apache et valide toujours le hachage du jeton en base. Le secours fonctionne pour la liste, la création et la déconnexion ; les jetons fictifs ou expirés restent refusés.

## Mot de passe, réinitialisation et suppression

Dans **Utilisateurs → Changer mon mot de passe**, chaque opérateur doit fournir son mot de passe actuel et confirmer le nouveau. Le serveur utilise toujours l’identifiant de la session, même si un autre identifiant est envoyé. Les anciennes sessions sont révoquées ; un nouveau jeton remplace celui de la session actuelle.

L’administrateur peut **Réinitialiser** le mot de passe d’un autre compte, en confirmant son propre mot de passe actuel. Il définit et confirme le nouveau mot de passe ; toutes les sessions de la cible sont révoquées. La récupération est manuelle auprès de l’administrateur : aucun lien ni e-mail automatique n’est envoyé. Le lien « Mot de passe oublié » de la connexion explique cette démarche.

**Supprimer** est réservé au même administrateur et demande aussi son mot de passe actuel ainsi qu’une confirmation explicite dans la modale. Le compte administrateur ne peut pas être supprimé. La suppression révoque les sessions sans effacer les rapports ni le journal d’activité. Changement, réinitialisation et suppression sont journalisés et transactionnels ; aucun mot de passe ne figure dans les traces.

Le bouton Administration des sites est masqué aux autres comptes. Les actions API `addSite`, `updateSite`, `deleteSite` sont refusées côté serveur pour toute autre identité ou pour une demande sans session. La lecture des sites reste disponible pour préparer les rapports.

Les tests d’intégration vérifient les permissions sans dépendre des boutons de l’interface, le refus d’une identité administrateur usurpée dans le corps de requête, l’ancien mot de passe, le renouvellement/révocation des sessions, les nouveaux identifiants, la conservation de l’historique et l’annulation d’une suppression en cas d’échec de journalisation. Aucun compte ni mot de passe réel n’a été modifié par ces tests.
