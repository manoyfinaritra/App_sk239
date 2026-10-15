# CTM — refonte et Synchronic

## Organisation

- `src/components/Layout/MainLayout.jsx` : sidebar CTM, en-tête, thème, identité issue de la connexion existante, Offcanvas mobile.
- `src/components/Menu.jsx` : quatre accès SK239 et historique enregistré, consultable à plat ou par site dans une modale plein écran sur mobile.
- `src/components/Synchronic/Synchronic.jsx` : import local, encodage, statistiques, recherche, filtres, pagination de consultation et téléchargements.
- `src/services/synchronic/parser.js` : décodage et parsing tabulé, codes officiels des six sites.
- `src/services/synchronic/dates.js` : dates issues des événements et périodes, sans recours à la date du poste.
- `src/services/synchronic/excel.js` : styles partagés, classeur individuel, groupé et archive ZIP.
- `src/dashboard.css` : présentation responsive, complément aux styles existants.
- `tests/synchronic.test.js` : tests de parsing, encodage, filtrage, dates, XLSX et ZIP.

Les formulaires, appels Axios, actions PHP, données MySQL et authentification existants sont conservés. Aucun événement Synchronic n'est envoyé au serveur. Les données importées restent en mémoire pendant la session et sont conservées lors d'un changement de module. Un rechargement de page les efface.

## Utilisation

1. Se connecter avec un compte existant, puis ouvrir Synchronic.
2. Importer un TXT. En automatique, UTF-8 strict est essayé avant Windows-1252. Changer l'encodage relit le même fichier.
3. Sélectionner un site pour l'export individuel. Les critères de recherche ne limitent pas les exports ; tous les événements du site sont inclus.
4. ZIP : un classeur par site renseigné, sans classeur vide. Groupé : six sections dans l'ordre officiel, feuille `synchronic`, puis quatre mentions de validation.

Les sites inconnus restent consultables ; un avertissement indique leur exclusion des exports officiels. Les fichiers mal structurés sont refusés avec une erreur de ligne. Les doublons sont préservés.

## Vérifications réalisées

Depuis `frontend` : `npm test`, `npm run lint`, `npm run build`.

Sept tests automatisés passent. Ils vérifient les accents, les encodages, les champs vides, les doublons, les codes des sites, les périodes, les fusions, les bordures, les réglages d'impression, les validations et la réouverture des classeurs de l'archive.

Le TXT de référence `DIM05.txt` contient 175 événements du 19 septembre 2026 en Windows-1252 : Ambilobe 18, Ampefiloha 35, Diego 39, Toamasina 31, Toliara 26, Tsaralalana 26. Les exemples XLSX fournis portent une autre date : leurs événements ne sont pas copiés. Le modèle groupé a été examiné : quatre colonnes, six titres fusionnés et mentions finales.

Les exports issus du TXT réel ont également été relus avec openpyxl, indépendamment d'ExcelJS. La syntaxe de `backend/data.php` a été vérifiée avec PHP.

## Vérifications restant à effectuer dans un navigateur

Aucun navigateur connecté n'était disponible pendant l'intervention. Les contrôles suivants restent donc manuels :

- À 375, 390, 768 et 1366 px : navigation, Offcanvas, formulaires, tableaux, modales et absence de débordement de page.
- Connexion valide/invalide, déconnexion, création/modification/suppression d'alarmes et CRUD des sites sur une base de test.
- Téléchargements déclenchés par les boutons, puis contrôle du téléchargement dans le navigateur.

La compilation signale un bundle JavaScript supérieur à 500 Ko, notamment du fait d'ExcelJS déjà utilisé par SK239. Aucun push GitHub ni déploiement n'a été effectué.

## Finition des exports destinés aux clients

La présentation commune est centralisée dans `src/services/reportStyles.js` et appliquée aux exports SK239, Synchronic et aux classeurs du ZIP : titres fusionnés, police Calibri, bordures complètes y compris sur les cellules vides, texte multiligne, hauteurs calculées, A4 paysage, largeur d'une page sans limiter le nombre de pages verticales, marges et pagination. Les quadrillages Excel sont masqués. Les remarques SK239 sont conservées dans l'export par site.

Les classeurs Synchronic individuel et groupé générés depuis le TXT fourni ont été ouverts et convertis en PDF dans LibreOffice. Leur rendu a été inspecté : première page de l'individuel et ensemble des 14 pages du groupé, avec zone de validation finale. Un classeur de test SK239 avec remarque multiligne et cellule vide a également été rendu et inspecté. Aucun envoi de mail n'est effectué par cette intervention. Une ouverture dans Microsoft Excel n'a pas été vérifiée.
