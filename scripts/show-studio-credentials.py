#!/usr/bin/env python3
"""Show Studio basic-auth credentials only in the owner's interactive terminal."""
import argparse
import json
import re
import shlex
import subprocess
import sys

REMOTE = r'''
import json, subprocess, sys
php = ("require '/var/www/html/vendor/autoload.php'; "
       "$a=require '/var/www/html/bootstrap/app.php'; "
       "$a->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); "
       "$s=App\\Models\\Service::where('uuid','0pzzinuqjsj5abgxobafhmnq')->firstOrFail(); "
       "echo json_encode([$s->environment_variables()->where('key','SERVICE_USER_ADMIN')->firstOrFail()->value,"
       "$s->environment_variables()->where('key','SERVICE_PASSWORD_ADMIN')->firstOrFail()->value]);")
try:
    result = subprocess.run(['docker','exec','coolify','php','-r',php], check=True,
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=20)
    values = json.loads(result.stdout)
    if not isinstance(values, list) or len(values) != 2 or not all(isinstance(x,str) and x for x in values):
        raise ValueError('Invalid result')
    sys.stdout.write(json.dumps(values))
except Exception:
    print('No se pudieron consultar las credenciales de Studio.', file=sys.stderr)
    sys.exit(1)
'''


def valid_host(host):
    return bool(re.fullmatch(r'[A-Za-z0-9_.-]+@[A-Za-z0-9:._%-]+', host)) and not host.startswith('-')


def main():
    parser = argparse.ArgumentParser(description='Mostrar las credenciales de Supabase Studio solo en una Terminal interactiva.')
    parser.add_argument('--host', required=True, help='Usuario y dirección SSH del servidor')
    args = parser.parse_args()
    if not valid_host(args.host):
        parser.error('Indica un destino SSH válido.')
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        parser.error('Ejecuta el comando en una Terminal interactiva, sin redirigir su salida.')
    try:
        result = subprocess.run(['ssh','-o','BatchMode=yes','-o','ConnectTimeout=10',args.host,
                                 'python3 -c ' + shlex.quote(REMOTE)],
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError('Remote access failed')
        values = json.loads(result.stdout)
        if not isinstance(values, list) or len(values) != 2 or not all(isinstance(x, str) and x and all(32 <= ord(c) < 127 for c in x) for x in values):
            raise ValueError('Unexpected response')
        print('Credenciales de Supabase Studio (no las compartas):')
        print('Usuario:', values[0])
        print('Contraseña:', values[1])
        return 0
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired):
        print('No se pudieron consultar las credenciales. Comprueba SSH y Coolify.', file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print('\nConsulta cancelada.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
