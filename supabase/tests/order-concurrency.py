#!/usr/bin/env python3
"""Real PostgreSQL concurrency tests in a disposable database.

Use a labelled disposable container, or --temporary-database to create and remove
a separate database in an existing PostgreSQL container. Shared-cluster mode
reuses existing roles and never alters production schemas, rows or privileges.
Auth and Storage are simulated. This script never opens WhatsApp or sends messages.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import threading
import uuid

ADMIN = str(uuid.uuid4())


def run_tests(sql):
    def scalar(statement):
        return sql(statement).stdout.strip()

    assert scalar("select count(*) from pg_tables where schemaname in ('public','private','auth','storage')") == '0', 'Use an empty database'
    sql("""create schema auth; create table auth.users(id uuid primary key);
        create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        grant usage on schema auth to anon, authenticated;
        grant execute on function auth.uid() to anon, authenticated;
        create schema storage;
        create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
        create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
        alter table storage.objects enable row level security;
        grant usage on schema storage to anon,authenticated;
        grant select,insert,delete on storage.objects to anon,authenticated;""")
    for migration in sorted((Path(__file__).resolve().parent.parent / 'migrations').glob('[0-9]*.sql')):
        sql('begin;\n' + migration.read_text() + '\ncommit;')
    sql(f"insert into auth.users values ('{ADMIN}'); insert into private.store_admins(user_id) values ('{ADMIN}');")
    admin = f"set role authenticated; set request.jwt.claim.sub='{ADMIN}';"

    def parallel(statements):
        barrier = threading.Barrier(len(statements))
        def run(statement):
            barrier.wait()
            # Keep the first transaction open briefly so its peer waits on real locks.
            return sql('begin;' + statement + ';select pg_sleep(0.3);commit;', check=False)
        with ThreadPoolExecutor(max_workers=len(statements)) as pool:
            return list(pool.map(run, statements))

    def product(stock):
        p, v = str(uuid.uuid4()), str(uuid.uuid4())
        sql(f"""begin;
            insert into public.products(id,name,slug) values ('{p}','Prueba aislada','{p}');
            insert into public.product_photos(product_id,storage_path,position) values ('{p}','products/{p}/{p}.jpg',1);
            update public.products set status='published' where id='{p}';
            insert into public.product_variants(id,product_id,price_minor,currency,stock_quantity)
            values ('{v}','{p}',2500,'NIO',{stock}); commit;""")
        return v

    def create_statement(variant, quantity, request=None):
        return ("set role service_role;select public.create_order_request("
                f"'{request or uuid.uuid4()}','Prueba aislada','0000000000',null,null,"
                f"'[{{\"variant_id\":\"{variant}\",\"quantity\":{quantity}}}]'::jsonb)")

    def order(variant, quantity):
        return json.loads(scalar(create_statement(variant, quantity)))['id']

    def confirm(oid):
        sql(admin + f"select public.set_order_status('{oid}','requested','in_conversation');"
                    f"select public.set_order_status('{oid}','in_conversation','confirmed');")

    def convert(oid, request=None):
        return admin + f"select public.convert_order_to_sale('{request or uuid.uuid4()}','{oid}')"

    def inventory(variant, stock, sales):
        assert scalar(f"select stock_quantity from public.product_variants where id='{variant}'") == str(stock)
        assert scalar(f"select count(*) from public.inventory_movements where variant_id='{variant}'") == str(sales)
        assert scalar(f"select count(*) from public.sale_lines where variant_id='{variant}'") == str(sales)

    v = product(10)
    req = str(uuid.uuid4())
    results = parallel([create_statement(v, 3, req)] * 2)
    assert all(r.returncode == 0 for r in results), [r.stderr for r in results]
    orders = [json.loads(r.stdout.strip())['id'] for r in results]
    assert orders[0] == orders[1]
    assert scalar(f"select count(*) from public.order_request_lines where variant_id='{v}'") == '1'
    inventory(v, 10, 0)
    print('Concurrent order retry: one order, stock unchanged')

    oid = orders[0]
    confirm(oid)
    inventory(v, 10, 0)
    sale_request = str(uuid.uuid4())
    results = parallel([convert(oid, sale_request)] * 2)
    assert all(r.returncode == 0 for r in results), [r.stderr for r in results]
    assert results[0].stdout.strip() == results[1].stdout.strip()
    inventory(v, 7, 1)
    sql(admin + f"select public.set_order_status('{oid}','confirmed','completed');")
    assert scalar(convert(oid, sale_request)) == results[0].stdout.strip()
    inventory(v, 7, 1)
    print('Concurrent confirmation/retry after completion: one sale and one stock deduction')

    v = product(10)
    oid = order(v, 3)
    confirm(oid)
    results = parallel([convert(oid), convert(oid)])
    assert sorted(r.returncode == 0 for r in results) == [False, True]
    assert 'already has a sale' in next(r.stderr for r in results if r.returncode)
    inventory(v, 7, 1)
    print('Double confirmation with different keys: second sale rejected, one deduction')

    v = product(5)
    orders = [order(v, 4), order(v, 4)]
    for oid in orders:
        confirm(oid)
    inventory(v, 5, 0)
    results = parallel([convert(oid) for oid in orders])
    assert sorted(r.returncode == 0 for r in results) == [False, True]
    assert 'Insufficient inventory' in next(r.stderr for r in results if r.returncode)
    inventory(v, 1, 1)
    print('Two orders competing for stock: one succeeds, overselling rejected atomically')
    print('PostgreSQL concurrency tests passed in isolated database')



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--container', required=True)
    parser.add_argument('--temporary-database', action='store_true',
                        help='Create/drop an isolated database in an existing container; never touch its postgres database')
    args = parser.parse_args()
    if not args.temporary_database:
        if not args.container.startswith('rocha-test-'):
            parser.error('Container name must start with rocha-test-')
        info = json.loads(subprocess.check_output(['docker', 'inspect', args.container], text=True))[0]
        labels = info.get('Config', {}).get('Labels') or {}
        if labels.get('com.rocha.disposable-test') != 'true':
            parser.error('Refusing a container without the disposable-test label')
        if info.get('HostConfig', {}).get('PortBindings'):
            parser.error('Use a disposable container without published ports')
        # Anonymous Docker volumes supplied by the image are allowed; host bind mounts are not.
        if any(m.get('Type') == 'bind' for m in info.get('Mounts', [])):
            parser.error('Use a disposable container without host bind mounts')
    database = 'rocha_test_' + uuid.uuid4().hex if args.temporary_database else 'postgres'

    def execute(statement, check=True, target=None):
        result = subprocess.run(['docker', 'exec', '-i', '-u', 'postgres', args.container,
                                 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1',
                                 '-U', 'postgres', '-d', target or database],
                                input=statement, text=True, capture_output=True, timeout=30)
        if check and result.returncode:
            raise AssertionError(result.stderr)
        return result

    if args.temporary_database:
        # Roles are cluster-wide. Reuse only; never create/alter roles in a shared cluster.
        assert execute("select count(*) from pg_roles where rolname in ('anon','authenticated','service_role')", target='postgres').stdout.strip() == '3'
        execute(f'create database {database} template template0;', target='postgres')
    else:
        execute('create role anon; create role authenticated; create role service_role;')
    try:
        run_tests(execute)
    finally:
        if args.temporary_database:
            execute(f'drop database {database} with (force);', target='postgres')
            print('Temporary test database removed')


if __name__ == '__main__':
    main()
