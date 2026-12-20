#!/usr/bin/env python3
"""Payment concurrency and authorization tests in a disposable PostgreSQL database.

Reuses the existing isolated runner, including its disposable-container checks and
shared-cluster mode that creates/drops only a separate database. No production
schemas, roles or rows are changed. No WhatsApp requests are made.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
from pathlib import Path
import threading
import uuid


def run_tests(sql):
    def scalar(statement):
        return sql(statement).stdout.strip()

    def uid():
        return str(uuid.uuid4())

    def literal(value):
        return 'null' if value is None else "'" + str(value).replace("'", "''") + "'"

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
    admin_id, other_admin, viewer = uid(), uid(), uid()
    sql(f"insert into auth.users values ('{admin_id}'),('{other_admin}'),('{viewer}'); insert into private.store_admins(user_id) values ('{admin_id}'),('{other_admin}');")

    def auth(actor=admin_id, role='authenticated'):
        return f"set role {role};set request.jwt.claim.sub='{actor or ''}';"

    variants = []
    for price in (20000, 22000):
        product, variant = uid(), uid()
        sql(f"insert into public.products(id,name,slug) values ('{product}','Prueba de pagos','{product}'); insert into public.product_variants(id,product_id,price_minor,currency,stock_quantity) values ('{variant}','{product}',{price},'NIO',50);")
        variants.append(variant)
    sale_request = uid()
    sale_lines = json.dumps([{'variant_id': variant, 'quantity': 1} for variant in variants])

    def create_sale(request=None):
        return scalar(auth() + f"select public.register_quick_sale('{request or uid()}',{literal(sale_lines)}::jsonb)")

    sale, duplicate_sale, competing_sale, cancelled_payment_sale = [create_sale(sale_request), create_sale(), create_sale(), create_sale()]
    cancelled_sale, empty_sale, zero_sale = uid(), uid(), uid()
    sql(f"""insert into public.sales(id,reference,currency,status) values
        ('{cancelled_sale}','CANCELLED','NIO','cancelled'),('{empty_sale}','EMPTY','NIO','completed'),('{zero_sale}','ZERO','NIO','completed');
        insert into public.sale_lines(sale_id,product_name,quantity,unit_price_minor) values ('{zero_sale}','Regalo',1,0);
        insert into public.payments(sale_id,amount_minor,method,status) values ('{cancelled_payment_sale}',42000,'cash','cancelled');""")

    def inventory_snapshot():
        return scalar("""select json_build_object(
          'variants',(select json_agg(row_to_json(t) order by t.id) from public.product_variants t),
          'movements',(select json_agg(row_to_json(t) order by t.id) from public.inventory_movements t),
          'sales',(select json_agg(row_to_json(t) order by t.id) from public.sales t),
          'lines',(select json_agg(row_to_json(t) order by t.id) from public.sale_lines t))""")

    baseline = inventory_snapshot()

    def payment(target=sale, amount=20000, method='cash', reference=None, request=None, actor=admin_id, role='authenticated'):
        return auth(actor, role) + f"select public.register_sale_payment({literal(request or uid())}::uuid,{literal(target)}::uuid,{literal(amount)}::bigint,{literal(method)},{literal(reference)})"

    def rejected(statement, message):
        before = scalar("select json_build_array((select count(*) from private.operation_requests),(select count(*) from public.payments))")
        result = sql(statement, check=False)
        assert result.returncode != 0 and message in result.stderr, result.stderr
        after = scalar("select json_build_array((select count(*) from private.operation_requests),(select count(*) from public.payments))")
        assert before == after, 'Rejected payment changed payments or operation ledger'

    def parallel(statements):
        barrier = threading.Barrier(len(statements))
        def run(statement):
            barrier.wait()
            return sql('begin;' + statement + ';select pg_sleep(0.3);commit;', check=False)
        with ThreadPoolExecutor(max_workers=len(statements)) as pool:
            return list(pool.map(run, statements))

    first_request = uid()
    cash_id = scalar(payment(request=first_request, reference='  PRUEBA-CASH  '))
    assert json.loads(scalar(f"select json_build_array(amount_minor,method,reference,created_by,status) from public.payments where id='{cash_id}'")) == [20000, 'cash', 'PRUEBA-CASH', admin_id, 'recorded']
    assert scalar(payment(request=first_request, reference='PRUEBA-CASH')) == cash_id
    assert scalar(f"select sum(amount_minor) from public.payments where sale_id='{sale}' and status='recorded'") == '20000'
    scalar(payment(amount=22000, method='bank_transfer', reference='PRUEBA-TRANSFER'))
    assert scalar(f"select count(*)||':'||sum(amount_minor) from public.payments where sale_id='{sale}' and status='recorded'") == '2:42000'
    assert scalar(payment(request=first_request, reference='PRUEBA-CASH')) == cash_id, 'Retry must work after balance is settled'
    print('Cash partial + bank transfer balance: two payments, exact total, same-key retry returns existing payment')

    for altered in (payment(request=first_request, amount=1, reference='PRUEBA-CASH'), payment(request=first_request, method='bank_transfer', reference='PRUEBA-CASH'), payment(request=first_request, reference='OTHER'), payment(request=first_request, target=duplicate_sale, reference='PRUEBA-CASH'), payment(request=first_request, actor=other_admin, reference='PRUEBA-CASH'), payment(request=sale_request)):
        rejected(altered, 'Request ID already used')
    rejected(payment(amount=1), 'Payment exceeds remaining balance')
    for amount in (0, -1, None, 1000000000001):
        rejected(payment(target=duplicate_sale, amount=amount), 'Invalid payment')
    for method in ('card', '', None):
        rejected(payment(target=duplicate_sale, method=method), 'Invalid payment')
    rejected(payment(target=duplicate_sale, reference='a' * 121), 'Invalid payment')
    rejected(payment(target=duplicate_sale, amount='1.5'), 'invalid input syntax')
    rejected(payment(target=cancelled_sale), 'Payments require a completed sale')
    rejected(payment(target=empty_sale), 'Invalid sale total')
    rejected(payment(target=zero_sale), 'Invalid sale total')
    rejected(payment(target=uid()), 'Sale not found')
    rejected(payment(target=duplicate_sale, actor=viewer), 'Not authorized')
    rejected(payment(target=duplicate_sale, actor=None), 'Not authorized')
    rejected(payment(target=duplicate_sale, role='anon'), 'permission denied')
    rejected(payment(target=duplicate_sale, role='service_role'), 'permission denied')
    assert scalar(auth(viewer) + 'select count(*) from public.payments') == '0', 'RLS must hide payments from nonadmins'
    assert scalar("select has_table_privilege('authenticated','public.payments','INSERT') or has_table_privilege('authenticated','public.payments','UPDATE') or has_table_privilege('authenticated','public.payments','DELETE')") == 'f'
    assert scalar("select relrowsecurity from pg_class where oid='public.payments'::regclass") == 't'
    print('Invalid amounts/methods/reference/sales, actor/payload collisions, anon/nonadmin and direct writes rejected; rejected operations leave no ledger/payment')

    repeat_id = uid()
    results = parallel([payment(target=duplicate_sale, amount=42000, request=repeat_id)] * 2)
    assert all(result.returncode == 0 for result in results), [result.stderr for result in results]
    assert results[0].stdout.strip() == results[1].stdout.strip()
    assert scalar(f"select count(*)||':'||sum(amount_minor) from public.payments where sale_id='{duplicate_sale}' and status='recorded'") == '1:42000'
    print('Concurrent same-key payments: both calls return one payment, no duplicate')

    results = parallel([payment(target=competing_sale, amount=30000), payment(target=competing_sale, amount=30000, method='bank_transfer')])
    assert sorted(result.returncode == 0 for result in results) == [False, True]
    assert 'Payment exceeds remaining balance' in next(result.stderr for result in results if result.returncode)
    assert scalar(f"select count(*)||':'||sum(amount_minor) from public.payments where sale_id='{competing_sale}' and status='recorded'") == '1:30000'
    scalar(payment(target=competing_sale, amount=12000))
    print('Distinct requests competing for the balance serialize: excess payment rejected; exact remaining balance accepted')

    scalar(payment(target=cancelled_payment_sale, amount=42000))
    assert scalar(f"select sum(amount_minor) from public.payments where sale_id='{cancelled_payment_sale}' and status='recorded'") == '42000'
    assert inventory_snapshot() == baseline, 'Payment recording changed stock, movements, sales or historical lines'
    print('Cancelled payments do not count toward balance. Inventory, movements, sale states and lines remain byte-for-byte identical')
    print('PostgreSQL payment tests passed in isolated database')


if __name__ == '__main__':
    # Reuse only the disposable runner; the suite above replaces its order tests.
    path = Path(__file__).with_name('order-concurrency.py')
    spec = importlib.util.spec_from_file_location('rocha_isolated_postgres', path)
    runner = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(runner)
    runner.run_tests = run_tests
    runner.main()
