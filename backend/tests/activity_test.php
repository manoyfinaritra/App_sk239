<?php
declare(strict_types=1);
require dirname(__DIR__) . '/activity.php';

class ActivityResponse extends Exception {
    public function __construct(public array $payload, public int $status) { parent::__construct(); }
}
function respond(array $payload, int $status = 200): never { throw new ActivityResponse($payload, $status); }
function check(bool $value, string $message): void { if (!$value) throw new RuntimeException($message); }
function route(PDO $db, string $action, array $input, ?array $user): ActivityResponse {
    try { activityRoutes($db, $action, $input, $user); }
    catch (ActivityResponse $response) { return $response; }
    throw new RuntimeException('Réponse absente.');
}

$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT)');
$db->exec("INSERT INTO users VALUES (1, 'operateur-a@test.invalid'), (2, 'operateur-b@test.invalid')");
$db->exec('CREATE TABLE activity_sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT)');
$db->exec('CREATE TABLE activity_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, user_email TEXT, module TEXT, action TEXT, details TEXT, occurred_at TEXT)');
$user = ['id' => 1, 'email' => 'operateur-a@test.invalid'];
$token = createActivitySession($db, $user);
check(strlen($token) === 64, 'Jeton aléatoire');
check($db->query('SELECT token_hash FROM activity_sessions')->fetchColumn() !== $token, 'Jeton stocké haché');
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
check((int) activityUser($db)['id'] === 1, 'Identité vérifiée côté serveur');
unset($_SERVER['HTTP_AUTHORIZATION']);
$_SERVER['HTTP_X_CTM_TOKEN'] = $token;
check((int) activityUser($db)['id'] === 1, 'En-tête X-CTM-Token reconnu sans Authorization (Apache)');
$_SERVER['HTTP_X_CTM_TOKEN'] = str_repeat('b', 64);
check(activityUser($db) === null, 'Faux jeton de secours refusé');
unset($_SERVER['HTTP_X_CTM_TOKEN']);
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . str_repeat('a', 64);
check(activityUser($db) === null, 'Faux jeton refusé');
check(route($db, 'getActivity', [], null)->status === 401, 'Historique réservé aux sessions connectées');
check(activityDate('2026-10-15T03:00:00+03:00') === '2026-10-15 00:00:00', 'Conversion UTC');
check(activityDate('2026-02-30T03:00:00+03:00') === null, 'Date impossible refusée');
check(route($db, 'getActivity', ['from' => 'incorrect'], $user)->status === 422, 'Filtre invalide refusé');
check(route($db, 'logActivity', ['event' => 'site_ajoute', 'details' => 'Fausse action serveur'], $user)->status === 422, 'Action serveur non déclarable par le navigateur');
$response = route($db, 'logActivity', ['event' => 'import_synchronic', 'details' => 'Fichier de test — accents préservés', 'user_id' => 2, 'occurred_at' => '2000-01-01'], $user);
check($response->status === 200, 'Action locale journalisée');
$record = $db->query('SELECT * FROM activity_log')->fetch();
check((int) $record['user_id'] === 1 && $record['occurred_at'] !== '2000-01-01', 'Identité et heure client ignorées');
$stmt = $db->prepare('INSERT INTO activity_log (user_id,user_email,module,action,details,occurred_at) VALUES (?,?,?,?,?,?)');
foreach ([['2026-10-13 04:00:00',1], ['2026-10-15 04:00:00',2], ['2026-10-13 03:59:59',1]] as [$date,$id]) $stmt->execute([$id, "operateur-$id@test.invalid", 'SK239', 'rapport_enregistre', 'Test', $date]);
$input = ['from' => '2026-10-13T07:00:00+03:00', 'until' => '2026-10-15T07:00:00+03:00'];
$period = route($db, 'getActivity', $input, $user)->payload;
check($period['total'] === 2, 'Fenêtre exacte de 48 h, bornes incluses');
check($period['events'][0]['occurred_at'] === '2026-10-15T04:00:00Z', 'Tri récent en premier, UTC explicite');
check(route($db, 'getActivity', [...$input, 'user_id' => 2], $user)->payload['total'] === 1, 'Filtre utilisateur');
check(route($db, 'getActivity', [...$input, 'module' => 'Synchronic'], $user)->payload['total'] === 0, 'Filtre module');
for ($i = 0; $i < 105; $i++) $stmt->execute([1, $user['email'], 'CTM', 'connexion', "Test $i", '2026-10-14 10:00:00']);
$first = route($db, 'getActivity', $input, $user)->payload;
$second = route($db, 'getActivity', [...$input, 'page' => 2], $user)->payload;
check(count($first['events']) === 100 && count($second['events']) === 7, 'Pagination complète');
check(!array_intersect(array_column($first['events'], 'id'), array_column($second['events'], 'id')), 'Aucun doublon entre les pages');
$activityActor = $user; $activityTarget = 'Site de test'; $data = ['nom' => 'Site de test']; $action = 'addSite';
$db->beginTransaction(); auditSuccessfulResponse(['success' => true]);
check(!$db->inTransaction(), 'Écriture métier et journal validés ensemble');
check($db->query('SELECT action FROM activity_log ORDER BY id DESC LIMIT 1')->fetchColumn() === 'site_ajoute', 'Action métier enregistrée');
unset($_SERVER['HTTP_AUTHORIZATION']);
$_SERVER['HTTP_X_CTM_TOKEN'] = $token;
check(route($db, 'deconnexion', [], $user)->status === 200 && activityUser($db) === null, 'Déconnexion journalisée et jeton révoqué');
echo "OK — sessions, horodatage serveur, 48 h, filtres, pagination, journalisation et déconnexion.\n";
