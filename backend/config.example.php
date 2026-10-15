<?php
// Pour la production, copier en config.local.php sur le serveur uniquement.
// Ce fichier privé est ignoré par Git. Ne pas y mettre de secrets avant copie.
// Alternative : CTM_DB_HOST, CTM_DB_NAME, CTM_DB_USER, CTM_DB_PASSWORD.
// En localhost, la configuration XAMPP existante reste utilisée.
return [
    'dbHost' => 'VOTRE_HOTE_MYSQL',
    'dbName' => 'VOTRE_BASE_MYSQL',
    'dbUser' => 'VOTRE_UTILISATEUR_MYSQL',
    'dbPass' => '',
];
