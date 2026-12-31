// deno test --allow-env supabase/tests/team_api_test.ts
// All outbound requests are simulated. Never use a real account in this test.
import { handle } from '../functions/create-moderator/handler.ts';

Deno.test('Team administration checks current membership, roles and explicit deletion', async () => {
  const realFetch = globalThis.fetch;
  const env = {
    SUPABASE_URL:'https://rnmfvvuujkuoovjewfxy.supabase.co',
    SUPABASE_PUBLISHABLE_KEYS:'{"default":"test-client"}',
    SUPABASE_SECRET_KEYS:'{"default":"sb_secret_test"}'
  };
  const previous = Object.keys(env).map(key => [key,Deno.env.get(key)] as const);
  const id = '00000000-0000-0000-0000-000000000001';
  const target = '00000000-0000-0000-0000-000000000002';
  const writes: Array<{path:string,method:string,body:Record<string,unknown>}> = [];
  let active = true, role = 'admin', other = 'moderator';
  const expect = (ok:boolean, reason:string) => { if (!ok) throw Error(reason); };
  try {
    for (const [key,value] of Object.entries(env)) Deno.env.set(key,value);
    globalThis.fetch = async (url,options) => {
      const path = String(url).slice(env.SUPABASE_URL.length);
      const headers = new Headers(options?.headers);
      if (path.startsWith('/auth/v1/admin/')) {
        expect(headers.get('apikey')==='sb_secret_test','No admin key');
        writes.push({path,method:options!.method!,body:JSON.parse(String(options?.body))});
        return Response.json({});
      }
      expect(headers.get('authorization')==='Bearer test-user','Missing caller context');
      if (path==='/auth/v1/user') return Response.json({id});
      if (path.endsWith('eq.'+id)) return Response.json([{active,role}]);
      if (path.endsWith('eq.'+target)) return Response.json(other ? [{role:other,user_id:target}] : []);
      throw Error('Unexpected request');
    };
    const create = {name:'Test',email:'example@example.org',password:'1234567890',role:'user'};
    const remove = {user_id:target,confirm:target.slice(-6)};
    const send = async (method:string,data:object,status:number,auth=true) => {
      const response = await handle(new Request('https://example.org/', {
        method,body:JSON.stringify(data),headers:auth ? {authorization:'Bearer test-user'} : {}
      }));
      expect(response.status===status, method+' expected '+status+' got '+response.status);
    };
    await send('POST',create,401,false);
    await send('DELETE',remove,401,false);
    for (role of ['user','moderator']) {
      await send('POST',create,403);
      await send('DELETE',remove,403);
    }
    role='admin';
    active=false;
    await send('DELETE',remove,403);
    active=true;
    await send('DELETE',{user_id:id,confirm:id.slice(-6)},400);
    await send('DELETE',{...remove,confirm:'wrong'},400);
    other='admin';
    await send('DELETE',remove,403);
    other='';
    await send('DELETE',remove,404);
    await send('POST',{...create,role:'admin'},400);
    await send('POST',{...create,password:'123456789'},400);
    expect(writes.length===0,'Unauthorized Auth Admin call');
    for (other of ['user','moderator']) {
      await send('POST',{...create,role:other},201);
      const added=writes.pop()!;
      const metadata=added.body.app_metadata as Record<string,unknown>;
      expect(added.path==='/auth/v1/admin/users' && added.method==='POST' &&
        metadata.bz_team_role===other && metadata.bz_created_by===id &&
        added.body.email_confirm===true && added.body.password===create.password,'Wrong creation data');
      await send('DELETE',remove,200);
      const deleted=writes.pop()!;
      expect(deleted.path==='/auth/v1/admin/users/'+target && deleted.method==='DELETE' &&
        deleted.body.should_soft_delete===false,'Wrong removal');
    }
  } finally {
    globalThis.fetch=realFetch;
    for (const [key,value] of previous) {
      if (value===undefined) Deno.env.delete(key);
      else Deno.env.set(key,value);
    }
  }
});
