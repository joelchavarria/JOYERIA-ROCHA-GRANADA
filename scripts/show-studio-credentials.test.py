import importlib.util
import io
from pathlib import Path
import sys
import types
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location('studio_credentials', Path(__file__).with_name('show-studio-credentials.py'))
studio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(studio)


class FakeTerminal(io.StringIO):
    def isatty(self):
        return True


class CredentialsTest(unittest.TestCase):
    def test_remote_script_is_valid(self):
        compile(studio.REMOTE, '<remote>', 'exec')

    def test_credentials_only_printed_to_interactive_terminal(self):
        output = FakeTerminal()
        secret = 'fake-test-password'
        args = ['show-studio-credentials.py', '--host', 'devtester@2001:db8::1']
        response = types.SimpleNamespace(returncode=0, stdout=studio.json.dumps(['example', secret]))
        with mock.patch.object(sys, 'argv', args), mock.patch.object(sys.stdin, 'isatty', return_value=True), \
             mock.patch.object(sys, 'stdout', output), mock.patch.object(studio.subprocess, 'run', return_value=response) as run:
            self.assertEqual(studio.main(), 0)
        self.assertIn(secret, output.getvalue())
        self.assertNotIn(secret, str(run.call_args.args))

    def test_redirected_output_does_not_run_remote_command(self):
        args = ['show-studio-credentials.py', '--host', 'devtester@2001:db8::1']
        with mock.patch.object(sys, 'argv', args), mock.patch.object(sys.stdin, 'isatty', return_value=True), \
             mock.patch.object(sys, 'stdout', io.StringIO()), mock.patch.object(sys, 'stderr', io.StringIO()), \
             mock.patch.object(studio.subprocess, 'run') as run:
            with self.assertRaises(SystemExit):
                studio.main()
            run.assert_not_called()

    def test_control_sequences_do_not_reach_terminal(self):
        output = FakeTerminal()
        args = ['show-studio-credentials.py', '--host', 'devtester@2001:db8::1']
        response = types.SimpleNamespace(returncode=0, stdout=studio.json.dumps(['example', '\x1b[31m']))
        with mock.patch.object(sys, 'argv', args), mock.patch.object(sys.stdin, 'isatty', return_value=True), \
             mock.patch.object(sys, 'stdout', output), mock.patch.object(sys, 'stderr', io.StringIO()), \
             mock.patch.object(studio.subprocess, 'run', return_value=response):
            self.assertEqual(studio.main(), 1)
        self.assertEqual(output.getvalue(), '')


if __name__ == '__main__':
    unittest.main()
