<?php
declare(strict_types=1);

function isAccountAdministrator(?array $actor): bool {
    return $actor !== null && strtolower(trim((string) $actor['email'])) === 'manoyfinaritra@gmail.com';
}

function validateAccountPassword(array $data): string {
    $password = $data['motdepasse'] ?? null;
    $confirmation = $data['confirmation'] ?? null;
    if (!is_string($password) || !is_string($confirmation)) respond(['success' => false, 'message' => 'Mot de passe et confirmation requis.'], 422);
    if (mb_strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0") || trim($password) === '') respond(['success' => false, 'message' => 'Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.'], 422);
    if ($password !== $confirmation) respond(['success' => false, 'message' => 'Les mots de passe ne correspondent pas.'], 422);
    return $password;
}

function accountRoutes(PDO $db, string $action, array $data, ?array $actor): void {
    if (!in_array($action, ['getUsers', 'addUser', 'changePassword', 'resetPassword', 'deleteUser'], true)) return;
    if (!$actor) respond(['success' => false, 'message' => 'Reconnectez-vous pour gérer les utilisateurs.'], 401);
    if ($action === 'getUsers') {
        respond(['success' => true, 'users' => $db->query('SELECT id, email FROM users ORDER BY email, id')->fetchAll()]);
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') respond(['success' => false, 'message' => 'Utilisez POST pour créer un utilisateur.'], 405);
    if (in_array($action, ['changePassword', 'resetPassword', 'deleteUser'], true)) {
        if ($action !== 'changePassword' && !isAccountAdministrator($actor)) respond(['success' => false, 'message' => 'Cette action est réservée au compte administrateur.'], 403);
        $id = $action === 'changePassword' ? (int) $actor['id'] : filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
        if (!$id || $id < 1) respond(['success' => false, 'message' => 'Utilisateur invalide.'], 422);
        if ($action === 'resetPassword' && $id === (int) $actor['id']) respond(['success' => false, 'message' => 'Pour votre compte, utilisez « Changer mon mot de passe ».'], 422);
        $password = $action === 'deleteUser' ? null : validateAccountPassword($data);
        $db->beginTransaction();
        $locking = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
        // Lire sous verrou pour vérifier le mot de passe actuel, même en cas de demandes simultanées.
        $stmt = $db->prepare('SELECT id, email, motdepasse FROM users WHERE id = ?' . $locking);
        $stmt->execute([$actor['id']]);
        $current = $stmt->fetch();
        $proof = $data['current_password'] ?? null;
        if (!$current || !is_string($proof) || !password_verify($proof, $current['motdepasse'])) respond(['success' => false, 'message' => 'Votre mot de passe actuel est incorrect.'], 403);
        $stmt->execute([$id]);
        $target = $stmt->fetch();
        if (!$target) respond(['success' => false, 'message' => 'Utilisateur introuvable.'], 404);
        if ($action === 'deleteUser' && (isAccountAdministrator($target) || $id === (int) $actor['id'])) respond(['success' => false, 'message' => 'Le compte administrateur ne peut pas être supprimé.'], 403);
        if ($action === 'resetPassword' && isAccountAdministrator($target)) respond(['success' => false, 'message' => 'Le compte administrateur doit utiliser le changement personnel.'], 403);
        $db->prepare('DELETE FROM activity_sessions WHERE user_id = ?')->execute([$id]);
        if ($action === 'deleteUser') {
            $db->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
            writeActivity($db, $actor, 'CTM', 'utilisateur_supprime', 'Compte supprimé : ' . $target['email'] . '. Sessions révoquées ; historique conservé.');
            $db->commit();
            respond(['success' => true, 'message' => 'Utilisateur supprimé et sessions révoquées.']);
        }
        $db->prepare('UPDATE users SET motdepasse = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $id]);
        writeActivity($db, $actor, 'CTM', $action === 'changePassword' ? 'motdepasse_modifie' : 'motdepasse_reinitialise', 'Mot de passe ' . ($action === 'changePassword' ? 'modifié' : 'réinitialisé') . ' pour ' . $target['email'] . '. Anciennes sessions révoquées.');
        $result = ['success' => true, 'message' => $action === 'changePassword' ? 'Votre mot de passe a été changé.' : 'Mot de passe réinitialisé. L’utilisateur doit se reconnecter.'];
        if ($action === 'changePassword') $result['user'] = ['id' => (int) $actor['id'], 'email' => $actor['email'], 'token' => createActivitySession($db, $actor)];
        $db->commit();
        respond($result);
    }
    $email = $data['email'] ?? null;
    $password = $data['motdepasse'] ?? null;
    $confirmation = $data['confirmation'] ?? null;
    if (!is_string($email) || !is_string($password) || !is_string($confirmation)) respond(['success' => false, 'message' => 'E-mail, mot de passe et confirmation requis.'], 422);
    $email = strtolower(trim($email));
    if ($email === 'manoyfinaritra@gmail.com' && !isAccountAdministrator($actor)) respond(['success' => false, 'message' => 'Cette adresse est réservée au compte administrateur.'], 403);
    if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) respond(['success' => false, 'message' => 'Adresse e-mail invalide.'], 422);
    // Bcrypt ne doit pas tronquer silencieusement un mot de passe à 72 octets.
    if (mb_strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0") || trim($password) === '') respond(['success' => false, 'message' => 'Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.'], 422);
    if ($password !== $confirmation) respond(['success' => false, 'message' => 'Les mots de passe ne correspondent pas.'], 422);
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $db->beginTransaction();
    // Le champ email TEXT existant n'a pas d'index unique. Le verrou sérialise
    // les créations concurrentes sans modifier le schéma des comptes.
    $locking = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
    $existing = $db->query('SELECT id, email FROM users ORDER BY id' . $locking)->fetchAll();
    foreach ($existing as $user) {
        if (strtolower(trim($user['email'])) === $email) respond(['success' => false, 'message' => 'Un utilisateur possède déjà cette adresse e-mail.'], 409);
    }
    $stmt = $db->prepare('INSERT INTO users (email, motdepasse) VALUES (?, ?)');
    $stmt->execute([$email, $hash]);
    $id = (int) $db->lastInsertId();
    writeActivity($db, $actor, 'CTM', 'utilisateur_ajoute', 'Compte utilisateur créé : ' . $email);
    $db->commit();
    respond(['success' => true, 'message' => 'Utilisateur créé.', 'user' => ['id' => $id, 'email' => $email]], 201);
}
