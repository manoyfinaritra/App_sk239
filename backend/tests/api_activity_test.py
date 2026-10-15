"""Exercise the real PHP routes against a disposable SQLite database.

Only the connection, schema bootstrap and input stream are substituted in a
temporary copy. No application database or external service is contacted.
"""
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile

backend = Path(__file__).resolve().parents[1]
php = shutil.which('php') or '/opt/lampp/bin/php'

with tempfile.TemporaryDirectory(prefix='ctm-activity-api-') as folder:
    root = Path(folder)
    database = root / 'test.sqlite'
    connection = sqlite3.connect(database)
    connection.executescript('''
        CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, motdepasse TEXT);
        CREATE TABLE site (id INTEGER PRIMARY KEY AUTOINCREMENT, acct INTEGER UNIQUE, nom TEXT, numeros TEXT, da TEXT, sa TEXT, ccl TEXT);
        CREATE TABLE rapport (id INTEGER PRIMARY KEY AUTOINCREMENT, titre TEXT, date_rapport TEXT, site TEXT, acct TEXT, call_no TEXT, detector TEXT, alarm_info TEXT, alarm_time TEXT, handle_remark TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE activity_sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT);
        CREATE TABLE activity_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, user_email TEXT, module TEXT, action TEXT, details TEXT, occurred_at TEXT);
    ''')
    password_hash = subprocess.check_output([php, '-r', 'echo password_hash("temporary-test-password", PASSWORD_DEFAULT);'], text=True)
    connection.execute('INSERT INTO users VALUES (1, ?, ?)', ('manoyfinaritra@gmail.com', password_hash))
    connection.commit()

    source = (backend / 'data.php').read_text()
    start = source.index('$httpHost =')
    end = source.index('    initializeActivity($db);', start)
    source = source[:start] + f'''try {{
    $db = new PDO('sqlite:{database}', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
''' + source[end:].replace('    initializeActivity($db);', '', 1)
    source = source.replace("file_get_contents('php://input')", "getenv('CTM_TEST_BODY')")
    (root / 'data.php').write_text(source)
    shutil.copyfile(backend / 'activity.php', root / 'activity.php')
    shutil.copyfile(backend / 'accounts.php', root / 'accounts.php')

    def request(body, token='', fallback=False):
        env = dict(os.environ, CTM_TEST_BODY=json.dumps(body), CTM_TEST_AUTH=f'Bearer {token}', CTM_TEST_FALLBACK=token if fallback else '')
        result = subprocess.run([php, '-r', '$_SERVER["REQUEST_METHOD"]="POST"; if (getenv("CTM_TEST_FALLBACK")) { $_SERVER["HTTP_X_CTM_TOKEN"]=getenv("CTM_TEST_FALLBACK"); } else { $_SERVER["HTTP_AUTHORIZATION"]=getenv("CTM_TEST_AUTH"); } require $argv[1];', str(root / 'data.php')], env=env, text=True, capture_output=True, check=True)
        if result.stderr:
            raise AssertionError(result.stderr)
        return json.loads(result.stdout)

    assert not request({'action': 'connexion', 'email': 'manoyfinaritra@gmail.com', 'motdepasse': 'wrong'})['success']
    login = request({'action': 'connexion', 'email': 'manoyfinaritra@gmail.com', 'motdepasse': 'temporary-test-password'})
    token = login['user']['token']
    assert request({'action': 'getActivity'}, token)['events'][0]['action'] == 'connexion'
    site = {'acct': 123, 'nom': 'Site de test', 'numeros': '000', 'da': 'DA', 'sa': '', 'ccl': ''}
    added = request({'action': 'addSite', **site}, token)
    assert added['success']
    assert request({'action': 'updateSite', **site, 'id': added['id'], 'nom': 'Site renommé'}, token)['success']
    assert request({'action': 'deleteSite', 'id': added['id']}, token)['success']
    assert not request({'action': 'addSite', 'acct': 0, 'nom': ''}, token)['success']
    assert connection.execute('SELECT COUNT(*) FROM activity_log WHERE action = "site_ajoute"').fetchone()[0] == 1
    assert request({'action': 'saveReport', 'titre': 'Rapport test', 'date_rapport': '2026-10-15T07:00', 'rows': [{'site': 'Site de test', 'alarmTime': '2026-10-15 06:45:00'}]}, token)['success']
    report_id = connection.execute('SELECT id FROM rapport').fetchone()[0]
    assert request({'action': 'deleteReportEvents', 'ids': [report_id]}, token)['deleted'] == 1
    assert request({'action': 'logActivity', 'event': 'export_synchronic', 'details': 'Archive de test préparée'}, token)['success']
    log = request({'action': 'getActivity'}, token)
    assert log['total'] == 7, log
    assert all(event['user_email'] == 'manoyfinaritra@gmail.com' and event['occurred_at'].endswith('Z') for event in log['events'])
    assert connection.execute('SELECT COUNT(*) FROM site').fetchone()[0] == 0
    assert connection.execute('SELECT COUNT(*) FROM rapport').fetchone()[0] == 0

    # Accounts: authentication, validation, hashing, duplicate rejection and audit.
    new_account = {'action': 'addUser', 'email': ' NEW.OPERATOR@Test.Invalid ', 'motdepasse': 'new-test-password', 'confirmation': 'new-test-password'}
    assert not request(new_account)['success']
    assert not request({'action': 'getUsers'})['success']
    for invalid in [
        {**new_account, 'email': 'invalid'},
        {**new_account, 'motdepasse': 'short', 'confirmation': 'short'},
        {**new_account, 'confirmation': 'different'},
        {**new_account, 'motdepasse': 'é' * 40, 'confirmation': 'é' * 40},
        {**new_account, 'motdepasse': ['invalid']},
    ]:
        assert not request(invalid, token)['success']
    created = request(new_account, token, fallback=True)
    assert created['success'] and created['user']['email'] == 'new.operator@test.invalid'
    assert set(created['user']) == {'id', 'email'}
    assert not request({**new_account, 'email': 'NEW.OPERATOR@TEST.INVALID'}, token)['success']
    assert connection.execute('SELECT COUNT(*) FROM users').fetchone()[0] == 2
    stored_hash = connection.execute('SELECT motdepasse FROM users WHERE id = ?', (created['user']['id'],)).fetchone()[0]
    assert stored_hash != new_account['motdepasse']
    listing = request({'action': 'getUsers'}, token, fallback=True)
    assert len(listing['users']) == 2 and all(set(user) == {'id', 'email'} for user in listing['users'])
    account_log = connection.execute('SELECT user_id, details FROM activity_log WHERE action = "utilisateur_ajoute"').fetchall()
    assert len(account_log) == 1 and account_log[0][0] == 1
    assert 'new.operator@test.invalid' in account_log[0][1] and new_account['motdepasse'] not in account_log[0][1]
    new_login = request({'action': 'connexion', 'email': ' NEW.OPERATOR@TEST.INVALID ', 'motdepasse': new_account['motdepasse']})
    assert new_login['success'] and new_login['user']['id'] == created['user']['id']

    # Permissions cannot be bypassed by changing the browser identity or target id.
    admin_password = 'temporary-test-password'
    operator_token = new_login['user']['token']
    for forbidden in [
        {'action': 'addSite', **site},
        {'action': 'updateSite', **site, 'id': 123},
        {'action': 'deleteSite', 'id': 123},
        {'action': 'deleteUser', 'id': 1, 'current_password': new_account['motdepasse']},
        {'action': 'resetPassword', 'id': 1, 'current_password': new_account['motdepasse'], 'motdepasse': 'forbidden-password', 'confirmation': 'forbidden-password'},
    ]:
        assert not request({**forbidden, 'email': 'manoyfinaritra@gmail.com'}, operator_token)['success']
    assert not request({'action': 'addSite', **site})['success']
    assert not request({'action': 'deleteUser', 'id': 1, 'current_password': admin_password}, token)['success']
    assert not request({'action': 'resetPassword', 'id': 1, 'current_password': admin_password, 'motdepasse': 'new-admin-password', 'confirmation': 'new-admin-password'}, token)['success']
    change = {'action': 'changePassword', 'id': 1, 'current_password': 'wrong', 'motdepasse': 'changed-password', 'confirmation': 'changed-password'}
    assert not request(change, operator_token)['success']
    changed = request({**change, 'current_password': new_account['motdepasse']}, operator_token, fallback=True)
    assert changed['success'] and changed['user']['id'] == created['user']['id']
    changed_token = changed['user']['token']
    assert not request({'action': 'getUsers'}, operator_token)['success']
    assert request({'action': 'getUsers'}, changed_token)['success']
    assert not request({'action': 'connexion', 'email': created['user']['email'], 'motdepasse': new_account['motdepasse']})['success']
    assert request({'action': 'connexion', 'email': created['user']['email'], 'motdepasse': 'changed-password'})['success']
    reset = {'action': 'resetPassword', 'id': created['user']['id'], 'current_password': admin_password, 'motdepasse': 'reset-password', 'confirmation': 'reset-password'}
    assert not request({**reset, 'current_password': 'incorrect'}, token)['success']
    assert request(reset, token, fallback=True)['success']
    assert not request({'action': 'getUsers'}, changed_token)['success']
    assert not request({'action': 'connexion', 'email': created['user']['email'], 'motdepasse': 'changed-password'})['success']
    reset_login = request({'action': 'connexion', 'email': created['user']['email'], 'motdepasse': 'reset-password'})
    assert reset_login['success']
    reset_token = reset_login['user']['token']

    # A journal write failure must roll back the associated business operation.
    connection.execute("CREATE TRIGGER reject_audit BEFORE INSERT ON activity_log BEGIN SELECT RAISE(ABORT, 'test audit unavailable'); END")
    connection.commit()
    env = dict(os.environ, CTM_TEST_BODY=json.dumps({'action': 'addSite', **site}), CTM_TEST_AUTH=f'Bearer {token}')
    failed = subprocess.run([php, '-r', '$_SERVER["REQUEST_METHOD"]="POST"; $_SERVER["HTTP_AUTHORIZATION"]=getenv("CTM_TEST_AUTH"); require $argv[1];', str(root / 'data.php')], env=env, text=True, capture_output=True, check=True)
    assert not json.loads(failed.stdout)['success']
    assert connection.execute('SELECT COUNT(*) FROM site').fetchone()[0] == 0
    env['CTM_TEST_BODY'] = json.dumps({**new_account, 'email': 'rollback@test.invalid'})
    failed_account = subprocess.run([php, '-r', '$_SERVER["REQUEST_METHOD"]="POST"; $_SERVER["HTTP_AUTHORIZATION"]=getenv("CTM_TEST_AUTH"); require $argv[1];', str(root / 'data.php')], env=env, text=True, capture_output=True, check=True)
    assert not json.loads(failed_account.stdout)['success']
    assert connection.execute('SELECT COUNT(*) FROM users').fetchone()[0] == 2
    env['CTM_TEST_BODY'] = json.dumps({'action': 'deleteUser', 'id': created['user']['id'], 'current_password': admin_password})
    failed_delete = subprocess.run([php, '-r', '$_SERVER["REQUEST_METHOD"]="POST"; $_SERVER["HTTP_AUTHORIZATION"]=getenv("CTM_TEST_AUTH"); require $argv[1];', str(root / 'data.php')], env=env, text=True, capture_output=True, check=True)
    assert not json.loads(failed_delete.stdout)['success']
    assert connection.execute('SELECT COUNT(*) FROM users').fetchone()[0] == 2
    assert request({'action': 'getUsers'}, reset_token)['success']
    password_before = connection.execute('SELECT motdepasse FROM users WHERE id = ?', (created['user']['id'],)).fetchone()[0]
    for body, identity in [
        ({**reset, 'motdepasse': 'rollback-password', 'confirmation': 'rollback-password'}, token),
        ({'action': 'changePassword', 'current_password': 'reset-password', 'motdepasse': 'rollback-password', 'confirmation': 'rollback-password'}, reset_token),
    ]:
        env['CTM_TEST_BODY'] = json.dumps(body)
        env['CTM_TEST_AUTH'] = f'Bearer {identity}'
        failed_password = subprocess.run([php, '-r', '$_SERVER["REQUEST_METHOD"]="POST"; $_SERVER["HTTP_AUTHORIZATION"]=getenv("CTM_TEST_AUTH"); require $argv[1];', str(root / 'data.php')], env=env, text=True, capture_output=True, check=True)
        assert not json.loads(failed_password.stdout)['success']
        assert connection.execute('SELECT motdepasse FROM users WHERE id = ?', (created['user']['id'],)).fetchone()[0] == password_before
        assert request({'action': 'getUsers'}, reset_token)['success']
    connection.execute('DROP TRIGGER reject_audit')
    connection.commit()
    before_history = connection.execute('SELECT COUNT(*) FROM activity_log WHERE user_id = ?', (created['user']['id'],)).fetchone()[0]
    assert request({'action': 'deleteUser', 'id': created['user']['id'], 'current_password': admin_password}, token, fallback=True)['success']
    assert connection.execute('SELECT COUNT(*) FROM users').fetchone()[0] == 1
    assert not request({'action': 'getUsers'}, reset_token)['success']
    assert not request({'action': 'connexion', 'email': created['user']['email'], 'motdepasse': 'reset-password'})['success']
    assert connection.execute('SELECT COUNT(*) FROM activity_log WHERE user_id = ?', (created['user']['id'],)).fetchone()[0] == before_history
    journal = request({'action': 'getActivity'}, token)['events']
    assert any(event['action'] == 'utilisateur_supprime' for event in journal)
    assert all('reset-password' not in event['details'] and admin_password not in event['details'] for event in journal)
    assert request({'action': 'deconnexion'}, token, fallback=True)['success']
    assert not request({'action': 'getActivity'}, token)['success']
    connection.close()
    print('OK — routes PHP : comptes utilisateurs, connexion, CRUD sites, rapports, historique, identité, rollback et déconnexion sur base isolée.')
