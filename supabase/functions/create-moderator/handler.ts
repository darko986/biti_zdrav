/// <reference lib="deno.ns" />
// Keep the existing staging endpoint for cached clients. No email is sent.
const allowedRoles = ['moderator', 'user'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const origins = ['https://darko986.github.io', 'http://127.0.0.1:4173', 'http://localhost:4173'];

export async function handle(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Origin': origins.includes(origin) ? origin : origins[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Cache-Control': 'no-store', 'Vary': 'Origin'
  };
  const reply = (status: number) => Response.json({ ok: status === 201 || status === 200 }, { status, headers });
  if (origin && !origins.includes(origin)) return reply(403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST' && req.method !== 'DELETE') return reply(405);
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply(401);
  const url = Deno.env.get('SUPABASE_URL');
  if (url !== 'https://rnmfvvuujkuoovjewfxy.supabase.co') return reply(503);

  try {
    const apikey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default
      || Deno.env.get('SUPABASE_ANON_KEY');
    const client = { headers: { apikey, authorization } };
    const auth = await fetch(url + '/auth/v1/user', client);
    if (!auth.ok) return reply(401);
    const { id } = await auth.json();
    if (!id) return reply(401);
    const team = await fetch(url + '/rest/v1/team_members?select=role,active&user_id=eq.' + encodeURIComponent(id), client);
    if (!team.ok) return reply(403);
    const [me] = await team.json();
    if (!me?.active || me.role !== 'admin') return reply(403);

    const input = await req.json().catch(() => null);
    const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
      || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!secret) return reply(503);
    const adminHeaders = new Headers({ apikey: secret, 'Content-Type': 'application/json' });
    if (!secret.startsWith('sb_secret_')) adminHeaders.set('Authorization', 'Bearer ' + secret);

    if (req.method === 'DELETE') {
      const target = input?.user_id;
      if (typeof target !== 'string' || !uuid.test(target) || target === id ||
          input.confirm !== target.slice(-6)) return reply(400);
      // Fetch the current role with the caller's RLS permissions before using Auth Admin.
      const check = await fetch(url + '/rest/v1/team_members?select=user_id,role&user_id=eq.' + target, client);
      if (!check.ok) return reply(403);
      const [member] = await check.json();
      if (!member || member.user_id !== target) return reply(404);
      if (!allowedRoles.includes(member.role)) return reply(403);
      const removed = await fetch(url + '/auth/v1/admin/users/' + target, {
        method: 'DELETE', headers: adminHeaders, body: JSON.stringify({ should_soft_delete: false })
      });
      return reply(removed.ok ? 200 : 502);
    }

    const role = input?.role === undefined ? 'moderator' : input.role;
    if (!allowedRoles.includes(role)) return reply(400);
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = input?.password;
    if (!name || name.length > 80 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || typeof password !== 'string' || Array.from(password.trim()).length < 10 ||
        new TextEncoder().encode(password).length > 72) return reply(400);

    const result = await fetch(url + '/auth/v1/admin/users', {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ email, password, email_confirm: true,
        app_metadata: { bz_created_by: id, bz_moderator_name: name, bz_team_role: role } })
    });
    if (result.ok) return reply(201);
    const { code } = await result.json().catch(() => ({}));
    if (['email_exists','user_already_exists'].includes(code)) return reply(409);
    return reply(result.status === 422 || result.status === 400 ? 400 : 502);
  } catch {
    return reply(502);
  }
}
