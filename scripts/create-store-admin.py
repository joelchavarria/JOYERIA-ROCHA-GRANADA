#!/usr/bin/env python3
"""Create the first store admin. Run interactively on the SSH-authorized Mac.

The password is read from the terminal and sent only over SSH stdin. The remote
side gets the service key locally from Coolify; neither secret is written to a
file, printed, or passed on a command line. Existing accounts are never reset.
"""
import argparse
import getpass
import json
import re
import shlex
import subprocess
import sys

REMOTE = r'''
import json, subprocess, sys, urllib.request, urllib.error, uuid

SERVICE = '0pzzinuqjsj5abgxobafhmnq'
DB = 'supabase-db-' + SERVICE
GATEWAY = 'supabase-envoy-' + SERVICE

def fail(message):
    print(message, file=sys.stderr, flush=True)
    sys.exit(1)

try:
    payload = json.load(sys.stdin)
    email, password = payload['email'], payload['password']
    if not isinstance(email, str) or not isinstance(password, str) or len(password) < 14:
        fail('Datos de alta inválidos.')
    php = ("require '/var/www/html/vendor/autoload.php'; "
           "$a=require '/var/www/html/bootstrap/app.php'; "
           "$a->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); "
           "$s=App\\Models\\Service::where('uuid','" + SERVICE + "')->firstOrFail(); "
           "echo $s->environment_variables()->where('key','SERVICE_SUPABASESERVICE_KEY')->firstOrFail()->value;")
    key = subprocess.check_output(['docker','exec','coolify','php','-r',php], stderr=subprocess.DEVNULL, text=True).strip()
    ip = subprocess.check_output(['docker','inspect','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',GATEWAY], stderr=subprocess.DEVNULL, text=True).strip()
    if not key or not ip:
        fail('Supabase o su configuración no están disponibles.')
    body = json.dumps({'email': email, 'password': password, 'email_confirm': True}).encode()
    del password, payload
    request = urllib.request.Request('http://' + ip + ':8000/auth/v1/admin/users', data=body,
        headers={'apikey':key, 'Authorization':'Bearer '+key, 'Content-Type':'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            user = json.load(response)
    except urllib.error.HTTPError as exc:
        fail('No se creó la cuenta (HTTP %s). Si ya existe, no se cambió su contraseña; revisa la cuenta en Supabase.' % exc.code)
    except Exception:
        fail('No se pudo confirmar el alta. Verifica si la cuenta ya existe antes de reintentar.')
    try:
        user_id = str(uuid.UUID(user['id']))
    except Exception:
        fail('No se pudo confirmar el identificador. Verifica la cuenta antes de reintentar.')
    query = "insert into private.store_admins(user_id) values ('" + user_id + "') on conflict do nothing;"
    result = subprocess.run(['docker','exec','-i',DB,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],
                            input=query, text=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if result.returncode:
        fail('La cuenta fue creada, pero no se pudo asignar el permiso de administrador. No vuelvas a crearla; revisa el usuario ' + user_id + '.')
    print('Cuenta creada y autorizada como administradora de la tienda.', flush=True)
except Exception:
    fail('No se pudo completar el alta. No se muestran datos sensibles; revisa la disponibilidad del servidor.')
'''


def valid_host(host):
    return bool(re.fullmatch(r'[A-Za-z0-9_.-]+@[A-Za-z0-9:._%-]+', host)) and not host.startswith('-')


def main():
    parser = argparse.ArgumentParser(description='Crear administrador de Joyería Rocha sin revelar la contraseña.')
    parser.add_argument('--host', help='Usuario y dirección SSH del servidor')
    parser.add_argument('--local', action='store_true', help='Ejecutar directamente en el servidor de Coolify, sin SSH')
    parser.add_argument('--email', required=True, help='Correo de la cuenta administradora')
    args = parser.parse_args()
    if args.local == bool(args.host) or (args.host and not valid_host(args.host)) or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', args.email) or len(args.email) > 254:
        parser.error('Indica exactamente --local o un destino SSH válido, además de un correo válido.')
    if not sys.stdin.isatty():
        parser.error('Ejecuta este comando directamente en una Terminal interactiva.')
    try:
        password = getpass.getpass('Contraseña nueva (mínimo 14 caracteres): ')
        confirmation = getpass.getpass('Repite la contraseña: ')
        if password != confirmation or len(password) < 14:
            print('Las contraseñas no coinciden o son demasiado cortas. No se creó ninguna cuenta.', file=sys.stderr)
            return 1
        payload = json.dumps({'email': args.email, 'password': password})
        del password, confirmation
        # The password travels only on stdin. In local mode no network or SSH is used.
        if args.local:
            result = subprocess.run(['python3', '-c', REMOTE], input=payload, text=True, timeout=60)
        else:
            result = subprocess.run(['ssh','-o','BatchMode=yes','-o','ConnectTimeout=10',args.host,
                                     'python3 -c ' + shlex.quote(REMOTE)], input=payload, text=True, timeout=60)
        return result.returncode
    except (EOFError, KeyboardInterrupt):
        print('\nOperación cancelada. Si ya se había iniciado el alta, comprueba la cuenta antes de reintentar.', file=sys.stderr)
        return 1
    except (OSError, subprocess.TimeoutExpired):
        print('No se pudo confirmar el resultado. Comprueba si la cuenta existe antes de reintentar.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
