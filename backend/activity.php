<?php
declare(strict_types=1);

function initializeActivity(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS activity_log (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL, user_email VARCHAR(255) NOT NULL,
        module VARCHAR(30) NOT NULL, action VARCHAR(60) NOT NULL,
        details TEXT NOT NULL, occurred_at DATETIME NOT NULL,
        INDEX activity_date (occurred_at, id), INDEX activity_user (user_id, occurred_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $db->exec("CREATE TABLE IF NOT EXISTS activity_sessions (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        user_id INT NOT NULL, expires_at DATETIME NOT NULL,
        INDEX session_expiry (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function activityNow(): string { return gmdate('Y-m-d H:i:s'); }

function activityAuthorization(): string {
    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    // Certains montages Apache/XAMPP ne recopient pas Authorization dans $_SERVER.
    if ($authorization === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strcasecmp($name, 'Authorization') === 0) { $authorization = $value; break; }
        }
    }
    // Même jeton et même validation ; aucun identifiant fourni par le client
    // n'est accepté comme preuve de connexion. Ne jamais utiliser l'URL.
    if ($authorization === '' && !empty($_SERVER['HTTP_X_CTM_TOKEN'])) {
        $authorization = 'Bearer ' . $_SERVER['HTTP_X_CTM_TOKEN'];
    }
    return trim($authorization);
}

function activityUser(PDO $db): ?array {
    $authorization = activityAuthorization();
    if (!preg_match('/^Bearer ([a-f0-9]{64})$/i', $authorization, $matches)) return null;
    $stmt = $db->prepare('SELECT u.id, u.email FROM activity_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?');
    $stmt->execute([hash('sha256', $matches[1]), activityNow()]);
    return $stmt->fetch() ?: null;
}

function createActivitySession(PDO $db, array $user): string {
    $token = bin2hex(random_bytes(32));
    $stmt = $db->prepare('INSERT INTO activity_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
    $stmt->execute([hash('sha256', $token), $user['id'], gmdate('Y-m-d H:i:s', time() + 7 * 86400)]);
    $db->prepare('DELETE FROM activity_sessions WHERE expires_at <= ?')->execute([activityNow()]);
    return $token;
}

function writeActivity(PDO $db, ?array $user, string $module, string $action, string $details): void {
    $stmt = $db->prepare('INSERT INTO activity_log (user_id, user_email, module, action, details, occurred_at) VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([$user['id'] ?? null, $user['email'] ?? 'Utilisateur non identifié (ancienne session)', $module, $action, mb_substr($details, 0, 2000), activityNow()]);
}

function activityDate(string $value): ?string {
    $date = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:sP', $value);
    $errors = DateTimeImmutable::getLastErrors();
    if (!$date || ($errors && ($errors['warning_count'] || $errors['error_count']))) return null;
    return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
}

function activityRoutes(PDO $db, string $action, array $data, ?array $user): void {
    if (!in_array($action, ['getActivity', 'logActivity', 'deconnexion'], true)) return;
    if (!$user) respond(['success' => false, 'message' => 'Reconnectez-vous pour accéder à l’historique et identifier vos actions.'], 401);
    if ($action === 'deconnexion') {
        $db->beginTransaction();
        writeActivity($db, $user, 'CTM', 'deconnexion', 'Déconnexion de l’application.');
        $authorization = activityAuthorization();
        $db->prepare('DELETE FROM activity_sessions WHERE token_hash = ?')->execute([hash('sha256', substr($authorization, 7))]);
        $db->commit();
        respond(['success' => true]);
    }
    if ($action === 'logActivity') {
        // Actions locales uniquement : les écritures métier sont journalisées par le serveur.
        $allowed = [
            'rapport_demarre' => 'SK239', 'alarme_ajoutee' => 'SK239', 'alarme_modifiee' => 'SK239', 'alarme_retiree' => 'SK239',
            'export_sk239' => 'SK239', 'export_sites' => 'SK239',
            'import_synchronic' => 'Synchronic', 'export_synchronic' => 'Synchronic',
        ];
        $event = (string) ($data['event'] ?? '');
        if (!isset($allowed[$event])) respond(['success' => false, 'message' => 'Action de journal invalide.'], 422);
        $details = $data['details'] ?? '';
        if (!is_string($details) || trim($details) === '' || mb_strlen($details) > 2000) respond(['success' => false, 'message' => 'Détails invalides.'], 422);
        writeActivity($db, $user, $allowed[$event], $event, $details);
        respond(['success' => true]);
    }
    $input = array_merge($_GET, $data);
    $until = isset($input['until']) ? activityDate((string) $input['until']) : activityNow();
    $from = isset($input['from']) ? activityDate((string) $input['from']) : ($until ? gmdate('Y-m-d H:i:s', strtotime($until . ' UTC') - 48 * 3600) : null);
    if (!$from || !$until || $from >= $until) respond(['success' => false, 'message' => 'Période invalide : la fin doit être après le début.'], 422);
    $page = max(1, (int) ($input['page'] ?? 1));
    $where = 'occurred_at >= ? AND occurred_at <= ?';
    $params = [$from, $until];
    if (!empty($input['user_id'])) { $where .= ' AND user_id = ?'; $params[] = (int) $input['user_id']; }
    if (!empty($input['module'])) { $where .= ' AND module = ?'; $params[] = (string) $input['module']; }
    $count = $db->prepare("SELECT COUNT(*) FROM activity_log WHERE $where");
    $count->execute($params);
    $total = (int) $count->fetchColumn();
    $offset = min($page - 1, 1000000) * 100;
    $stmt = $db->prepare("SELECT id, user_id, user_email, module, action, details, occurred_at FROM activity_log WHERE $where ORDER BY occurred_at DESC, id DESC LIMIT 100 OFFSET $offset");
    $stmt->execute($params);
    $events = $stmt->fetchAll();
    foreach ($events as &$event) $event['occurred_at'] = str_replace(' ', 'T', $event['occurred_at']) . 'Z';
    unset($event);
    $operators = $db->query('SELECT DISTINCT user_id AS id, user_email AS email FROM activity_log WHERE user_id IS NOT NULL ORDER BY user_email')->fetchAll();
    respond(['success' => true, 'events' => $events, 'operators' => $operators, 'total' => $total, 'page' => $page, 'from' => str_replace(' ', 'T', $from) . 'Z', 'until' => str_replace(' ', 'T', $until) . 'Z', 'timezone' => 'Indian/Antananarivo']);
}

function auditSuccessfulResponse(array $payload): void {
    global $db, $data, $action, $activityActor, $activityTarget;
    if (empty($payload['success']) || !isset($db)) return;
    $events = [
        'addSite' => ['site_ajoute', 'Site ajouté'], 'updateSite' => ['site_modifie', 'Site modifié'],
        'deleteSite' => ['site_supprime', 'Site supprimé'], 'saveReport' => ['rapport_enregistre', 'Rapport enregistré'],
        'deleteReportEvents' => ['rapports_supprimes', 'Événements de rapport supprimés'],
        'deleteSiteEvents' => ['rapports_supprimes', 'Événements du site supprimés'],
    ];
    if (!isset($events[$action])) return;
    [$event, $label] = $events[$action];
    $details = $label . ' : ' . ($activityTarget ?? $data['nom'] ?? $data['titre'] ?? $data['site'] ?? '');
    if (isset($payload['count'])) $details .= ' — ' . $payload['count'] . ' événement(s).';
    if (isset($payload['deleted'])) $details .= ' — ' . $payload['deleted'] . ' événement(s).';
    if ($action === 'deleteReportEvents') $details .= ' Identifiants : ' . implode(', ', array_slice((array) ($data['ids'] ?? []), 0, 100));
    writeActivity($db, $activityActor, 'SK239', $event, $details);
    if ($db->inTransaction()) $db->commit();
}
