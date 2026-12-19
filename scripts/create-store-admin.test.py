import importlib.util
import io
from pathlib import Path
import sys
import types
import unittest
import urllib.error
import urllib.request
from unittest import mock

spec = importlib.util.spec_from_file_location('store_admin', Path(__file__).with_name('create-store-admin.py'))
admin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(admin)


class AdminSetupTest(unittest.TestCase):
    def test_remote_script_is_valid_and_has_no_embedded_secrets(self):
        compile(admin.REMOTE, '<remote>', 'exec')
        self.assertNotIn('SERVICE_ROLE_KEY=', admin.REMOTE)

    def test_password_travels_via_stdin_not_process_arguments(self):
        password = 'testing-long-password-123'
        args = ['create-store-admin.py', '--host', 'devtester@2001:db8::1', '--email', 'test@example.com']
        with mock.patch.object(sys, 'argv', args), mock.patch.object(sys.stdin, 'isatty', return_value=True), \
             mock.patch.object(admin.getpass, 'getpass', side_effect=[password, password]), \
             mock.patch.object(admin.subprocess, 'run', return_value=types.SimpleNamespace(returncode=0)) as run:
            self.assertEqual(admin.main(), 0)
            self.assertNotIn(password, str(run.call_args.args))
            self.assertEqual(admin.json.loads(run.call_args.kwargs['input'])['password'], password)

    def test_mismatch_prevents_remote_action(self):
        args = ['create-store-admin.py', '--host', 'devtester@2001:db8::1', '--email', 'test@example.com']
        with mock.patch.object(sys, 'argv', args), mock.patch.object(sys.stdin, 'isatty', return_value=True), \
             mock.patch.object(admin.getpass, 'getpass', side_effect=['long-password-123', 'different-password']), \
             mock.patch.object(admin.subprocess, 'run') as run, mock.patch.object(sys, 'stderr', new_callable=io.StringIO):
            self.assertEqual(admin.main(), 1)
            run.assert_not_called()

    def test_host_validation(self):
        self.assertTrue(admin.valid_host('devtester@2001:db8::1'))
        self.assertFalse(admin.valid_host('root@example.com;whoami'))
        self.assertFalse(admin.valid_host('-oProxyCommand=x'))

    def test_remote_creates_and_grants_without_exposing_secrets(self):
        password, key = 'testing-long-password-123', 'fake-privileged-test-key'
        uid = '00000000-0000-0000-0000-000000000001'
        response = mock.MagicMock()
        response.__enter__.return_value = io.StringIO(admin.json.dumps({'id': uid}))
        payload = admin.json.dumps({'email': 'test@example.com', 'password': password})
        with mock.patch.object(sys, 'stdin', io.StringIO(payload)), mock.patch.object(sys, 'stdout', new_callable=io.StringIO) as output, \
             mock.patch('subprocess.check_output', side_effect=[key, '10.0.3.12']), \
             mock.patch('subprocess.run', return_value=types.SimpleNamespace(returncode=0)) as psql, \
             mock.patch.object(urllib.request, 'urlopen', return_value=response) as urlopen:
            exec(compile(admin.REMOTE, '<remote>', 'exec'), {})
        self.assertNotIn(key, output.getvalue())
        self.assertNotIn(password, output.getvalue())
        self.assertIn(uid, psql.call_args.kwargs['input'])
        self.assertNotIn(key, str(psql.call_args.args))
        request = urlopen.call_args.args[0]
        self.assertTrue(admin.json.loads(request.data)['email_confirm'])

    def test_existing_account_does_not_grant_or_reset(self):
        payload = admin.json.dumps({'email': 'test@example.com', 'password': 'testing-long-password-123'})
        error = urllib.error.HTTPError('http://internal', 422, 'already exists', {}, None)
        with mock.patch.object(sys, 'stdin', io.StringIO(payload)), mock.patch.object(sys, 'stderr', new_callable=io.StringIO), \
             mock.patch('subprocess.check_output', side_effect=['fake-key', '10.0.3.12']), \
             mock.patch('subprocess.run') as psql, mock.patch.object(urllib.request, 'urlopen', side_effect=error):
            with self.assertRaises(SystemExit):
                exec(compile(admin.REMOTE, '<remote>', 'exec'), {})
            psql.assert_not_called()


if __name__ == '__main__':
    unittest.main()
