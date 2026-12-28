# Contrôle des horaires des banques

La rubrique **Contrôle horaires** compare les événements disponibles par banque et par journée. La règle validée est une plage autorisée : aucune ouverture avant **06:00:00**, aucune fermeture après **21:30:00**, en heure locale de Madagascar. Une ouverture à 08:00 ou une fermeture à 18:00 est acceptée. Aucune tolérance implicite n’est appliquée à la seconde.

## Résultats

- **Hors plage** : au moins une ouverture avant 06:00 ou une fermeture après 21:30. Tous les écarts de la journée sont indiqués, même s’il existe plusieurs cycles ou doublons.
- **Dans la plage** : les ouvertures/fermetures reconnues respectent les limites et une fermeture suit la dernière ouverture observée.
- **Données incomplètes** : ouverture ou fermeture absente, chronologie incomplète, ou horodatage inexploitable. Une absence ne constitue pas une preuve de violation ni de conformité.

Les filtres permettent de choisir SK239 ou Synchronic, une journée, une banque et l’affichage des seules anomalies. Le tableau montre la première ouverture, la dernière fermeture, le nombre d’événements retenus et les raisons du classement. Par défaut, la journée la plus récente avec événements reconnus est sélectionnée ; sans données, la date de Madagascar est proposée.

## Événements utilisés comme indicateurs

**SK239** : C = ouverture (désarmement), B = fermeture (armement). Deux correspondances se complètent :

| Numéros | Responsable | Zone selon le numéro |
|---|---|---|
| 1, 2, 3 | DA | 1 : porte principale ; 2 : GAB ; 3 : coffre |
| 4, 5, 6 | SA | 4 : porte principale ; 5 : GAB ; 6 : coffre |
| 7, 8, 9 | CCL | 7 : porte principale ; 8 : GAB ; 9 : coffre |

Le contrôle des horaires de l’agence ne prend en compte que sa porte principale, soit C1/C4/C7 et B1/B4/B7. Les mouvements du GAB et du coffre ne créent pas d’alerte sur l’ouverture de l’agence. Les sites GAB autonomes (repérés par le mot GAB dans leur nom) utilisent seulement C1 et B1 pour l’armement/désarmement ; leur zone est GAB et ils restent exclus de la règle horaire des agences. Le formulaire propose des libellés de zone/responsable pour les codes et limite les codes C/B à C1/B1 sur ces sites. Les détecteurs numériques techniques restent distincts des codes C/B.

Cette correspondance est partagée par le contrôle, les libellés du formulaire et les informations d’alarme affichées/exportées. Le code, le rôle et le nom renseigné dans le site sont affichés pour les événements retenus et les anomalies. L’heure provient de `alarm_time`, pas de la date d’enregistrement du rapport.

**Synchronic** : une mise en arrêt est une ouverture et une mise en marche est une fermeture, conformément à la règle métier confirmée. Tous les groupes sont pris en compte pour les six sites configurés ; aucune restriction au seul groupe AGENCE. Les libellés avec ou sans préfixe « Info. de » et les accents sont acceptés. L’utilisateur et le groupe sont affichés lorsqu’ils sont présents dans le TXT. Les événements « App alarme », « Dis alarme » et badges ne sont pas assimilés à une mise en arrêt/marche.

Ces transitions d’alarme restent des indicateurs de l’ouverture/fermeture des agences ; elles ne prouvent pas le passage physique d’une porte. Le contrôle est calculé à partir des rapports ou du TXT disponibles, sans collecte continue ni notification en temps réel. Aucune donnée métier ni structure MySQL n’est modifiée. Les sources ne sont pas fusionnées automatiquement pour éviter de mélanger des événements de systèmes distincts.

## Vérifications

`npm test` inclut dix tests de contrôle horaire : bornes exactes, plage autorisée, secondes, ordre des événements, doublons, cycles multiples, données manquantes, groupes exclus, dates invalides et correspondances Synchronic. Les neuf tests préexistants passent également. Les correspondances C/B pour chaque numéro de 1 à 9, les trois responsables et les groupes Synchronic autres qu’AGENCE sont vérifiés. ESLint et la compilation React passent.

Le TXT de référence du 19 septembre 2026 a été analysé : Diego présente une mise en marche du groupe agence à **21:35:29**, détectée hors plage. Les événements sans mise en arrêt/marche restent exclus. Le rendu navigateur n’a pas été vérifié. Cette évolution est locale : aucun push GitHub ni déploiement InfinityFree n’a été effectué.
