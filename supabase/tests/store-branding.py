#!/usr/bin/env python3
"""Branding permissions, optimistic updates and deletion races in isolated PostgreSQL.
Storage/Auth are metadata stubs; upload MIME/size enforcement requires Storage API
verification separately. Never applies migrations to the production database.
"""
from concurrent.futures import ThreadPoolExecutor
import importlib.util
import json
from pathlib import Path
import threading
import time
import uuid


def run_tests(sql):
    def scalar(q): return sql(q).stdout.strip()
    def uid(): return str(uuid.uuid4())
    def literal(value): return 'null' if value is None else "'" + str(value).replace("'", "''") + "'"
    assert scalar("select count(*) from pg_tables where schemaname in ('public','private','auth','storage')") == '0'
    sql("""create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
      create schema storage;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated;
      grant select,insert,update,delete on storage.objects to anon,authenticated;""")
    for migration in sorted((Path(__file__).resolve().parent.parent / 'migrations').glob('[0-9]*.sql')):
        sql('begin;\n' + migration.read_text() + '\ncommit;')
    admin, viewer = uid(), uid()
    sql(f"insert into auth.users values ('{admin}'),('{viewer}');insert into private.store_admins(user_id) values ('{admin}');")
    def auth(actor=admin, role='authenticated'): return f"set role {role};set request.jwt.claim.sub='{actor or ''}';"
    def save(logo=None, cover=None, version=0, actor=admin, role='authenticated'):
        return auth(actor,role) + f"select public.save_store_branding({literal(logo)},{literal(cover)},{literal(version)}::bigint)"
    def upload(path, actor=admin, role='authenticated'):
        return auth(actor,role) + f"insert into storage.objects(bucket_id,name) values ('store-branding',{literal(path)})"
    def state(): return json.loads(scalar('select public.public_store_branding()'))
    def rejected(q,message):
        before=scalar('select row_to_json(s) from public.store_settings s')
        r=sql(q,check=False)
        assert r.returncode and message in r.stderr,r.stderr
        assert scalar('select row_to_json(s) from public.store_settings s')==before,'Rejected save changed store settings'
    def remove(path):
        return auth() + f"with deleted as (delete from storage.objects where bucket_id='store-branding' and name={literal(path)} returning id) select count(*) from deleted"

    bucket=json.loads(scalar("select row_to_json(b) from storage.buckets b where id='store-branding'"))
    assert bucket['public'] is True and bucket['file_size_limit']==524288
    assert bucket['allowed_mime_types']==['image/webp','image/jpeg']
    assert scalar(auth(role='anon')+'select public.public_store_branding()')==''
    rejected(save(), 'Configure the store')
    staged=f'logo/{uid()}.webp';sql(upload(staged));assert scalar(remove(staged))=='1'
    sql(auth()+"select public.save_store_settings('Joyería Rocha','Calle de prueba','+50500000000','PRIVATE BANK DETAILS')")
    assert state()=={'business_name':'Joyería Rocha','logo_path':None,'cover_path':None,'branding_version':0}
    public=json.loads(scalar(auth(role='anon')+'select public.public_store_branding()'))
    assert set(public)=={'business_name','logo_path','cover_path','branding_version'}
    rejected(auth(role='anon')+'select payment_details from public.store_settings','permission denied')
    rejected(auth()+"update public.store_settings set business_name='changed'",'permission denied')
    print('Public branding exposes exactly four fields; direct/private access denied; public bucket configured at512KiB WebP/JPEG')

    logo, cover=f'logo/{uid()}.webp',f'cover/{uid()}.jpg'
    for path in [logo,cover]:sql(upload(path))
    for bad in ['logo/not-a-uuid.webp',f'logo/{uid()}.png',f'logo/{uid()}.svg',f'other/{uid()}.jpg',f'../logo/{uid()}.jpg']:
        rejected(upload(bad),'row-level security')
    rejected(upload(f'logo/{uid()}.jpg',actor=viewer),'row-level security')
    rejected(upload(f'logo/{uid()}.jpg',role='anon'),'row-level security')
    assert scalar(auth(role='anon')+"select count(*) from storage.objects where bucket_id='store-branding'")=='0'
    assert scalar(auth(viewer)+"select count(*) from storage.objects where bucket_id='store-branding'")=='0'
    assert scalar(auth()+"select count(*) from storage.objects where bucket_id='store-branding'")=='2'
    assert scalar(auth()+f"with changed as (update storage.objects set name='overwrite' where name={literal(logo)} returning id) select count(*) from changed")=='0'
    rejected(auth()+f"insert into storage.objects(bucket_id,name) values ('store-branding',{literal(logo)}) on conflict(bucket_id,name) do update set name=excluded.name",'row-level security')
    rejected(save(logo,cover,actor=viewer),'Not authorized')
    rejected(save(logo,cover,actor=None),'Not authorized')
    rejected(save(logo,cover,role='anon'),'permission denied')
    for args in [(cover,logo,0),('',None,0),(f'https://example.invalid/{logo}',None,0),(logo,cover,None),(logo,cover,-1)]:
        rejected(save(*args),'Invalid brand assets')
    missing=f'logo/{uid()}.webp'
    sql(f"insert into storage.objects(bucket_id,name) values ('product-photos',{literal(missing)})")
    rejected(save(missing,None),'Brand asset object does not exist')
    assert scalar(save(logo,cover))=='1'
    assert scalar(save(logo,cover))=='1','Lost response retry should return the current version'
    assert scalar(remove(logo))=='0' and scalar(remove(cover))=='0','Referenced objects must not be removable'
    rejected(save(None,None,0),'Brand assets changed')
    assert scalar(auth()+"select payment_details from public.store_settings")=='PRIVATE BANK DETAILS'
    sql(auth()+"select public.save_store_settings('Rocha actualizada','Dirección nueva','+50500000000','PRIVATE UPDATED')")
    assert state()=={'business_name':'Rocha actualizada','logo_path':logo,'cover_path':cover,'branding_version':1}
    assert scalar(save(None,None,1))=='2'
    assert scalar(remove(logo))=='1' and scalar(remove(cover))=='1'
    print('Admin-only immutable uploads, prefix/bucket checks, optimistic version conflict and retry, staged-only deletion and name-edit preservation passed')

    def parallel(statements,delays=None):
        barrier=threading.Barrier(len(statements));delays=delays or [0]*len(statements)
        def run(item):
            i,q=item;barrier.wait();time.sleep(delays[i])
            return sql('begin;'+q+';select pg_sleep(0.35);commit;',check=False)
        with ThreadPoolExecutor(max_workers=len(statements)) as pool:return list(pool.map(run,enumerate(statements)))
    one,two=f'logo/{uid()}.webp',f'logo/{uid()}.jpg'
    sql(upload(one));sql(upload(two))
    results=parallel([save(one,None,2),save(two,None,2)])
    assert sorted(r.returncode==0 for r in results)==[False,True]
    assert 'Brand assets changed' in next(r.stderr for r in results if r.returncode)
    current=state();assert current['branding_version']==3 and current['logo_path'] in (one,two)
    assert scalar(save(current['logo_path'],None,2))=='3'
    print('Concurrent administrators with the same expected version: one update, one conflict, safe retry')

    for delays in ([0,.15],[.15,0],[0,0]):
        version=state()['branding_version'];scalar(save(None,None,version));version=state()['branding_version']
        target=f'logo/{uid()}.webp';sql(upload(target))
        results=parallel([save(target,None,version),remove(target)],delays)
        assert results[1].returncode==0,results[1].stderr
        if results[0].returncode:assert 'Brand asset object does not exist' in results[0].stderr,results[0].stderr
        current=state()
        if current['logo_path'] is not None:
            assert current['logo_path']==target
            assert scalar(f"select count(*) from storage.objects where bucket_id='store-branding' and name={literal(target)}")=='1'
        else:assert scalar(f"select count(*) from storage.objects where bucket_id='store-branding' and name={literal(target)}")=='0'
    print('Publication vs orphan deletion races leave no dangling logo references')
    print('Isolated PostgreSQL branding tests passed; MIME bytes/Storage HTTP upload not simulated')

if __name__=='__main__':
    spec=importlib.util.spec_from_file_location('rocha_isolated_postgres',Path(__file__).with_name('order-concurrency.py'))
    runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
    runner.run_tests=run_tests;runner.main()
