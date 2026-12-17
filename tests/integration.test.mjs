import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID, createHash} from 'node:crypto';
import {PrismaClient} from '@prisma/client';

const db = new PrismaClient();
const origin = process.env.WEB_ORIGIN;
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/api/';
const password = 'test-password-for-sprint-one';
const emails = [];
async function request(path,{data,cookie,expected=200,requestOrigin=origin}={}) {
  const res = await fetch(new URL(path,base),{method:data?'POST':'GET',headers:{
    origin:requestOrigin,'content-type':'application/json',...(cookie?{cookie}:{})
  },body:data?JSON.stringify(data):undefined});
  assert.equal(res.status,expected,path);
  return res;
}
async function account() {
  const email = randomUUID()+'@example.test';
  emails.push(email);
  const user = await (await request('auth/register',{data:{email,password},expected:201})).json();
  assert.equal(user.role,'CUSTOMER');
  assert.equal(user.passwordHash,undefined);
  const login = await request('auth/login',{data:{email,password}});
  const header = login.headers.get('set-cookie');
  assert.match(header,/httponly/i);assert.match(header,/samesite=strict/i);
  return {...user,cookie:header.split(';')[0]};
}
before(()=>{assert.ok(origin && process.env.DATABASE_URL,'Use a dedicated test database and set WEB_ORIGIN');});
after(async()=>{
  await db.wedding.deleteMany({where:{owner:{email:{in:emails}}}});
  await db.audit_logs.deleteMany({where:{users:{email:{in:emails}}}});
  await db.user.deleteMany({where:{email:{in:emails}}});
  await db.$disconnect();
});
test('health and customer session lifecycle',async()=>{
  assert.deepEqual(await (await request('health')).json(),{status:'ok'});
  await request('auth/me',{expected:401});
  const a = await account();
  const stored = await db.user.findUniqueOrThrow({where:{id:a.id}});
  assert.match(stored.passwordHash,/^argon2id-v1:[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal((await db.session.findFirstOrThrow({where:{userId:a.id}})).digest,
    createHash('sha256').update(a.cookie.split('=')[1]).digest('hex'));
  await request('auth/me',{cookie:a.cookie});
  await request('auth/register',{data:{email:a.email.toUpperCase(),password},expected:409});
  await request('auth/register',{data:{email:a.email,password,role:'ADMIN'},expected:400});
  await request('auth/login',{data:{email:a.email,password:password+'x'},expected:401});
  await request('auth/logout',{data:{},cookie:a.cookie,requestOrigin:'https://elsewhere.test',expected:403});
  await request('auth/logout',{data:{},cookie:a.cookie,expected:204});
  await request('auth/me',{cookie:a.cookie,expected:401});
});
test('owner scope, staff permission boundaries, suspension and expiry',async()=>{
  const a=await account(), b=await account();
  const wedding=await (await request('weddings',{cookie:a.cookie,data:{name:'Test wedding'},expected:201})).json();
  await request('weddings/'+wedding.id,{cookie:a.cookie});
  await request('weddings/'+wedding.id,{cookie:b.cookie,expected:404});
  assert.deepEqual(await (await request('weddings',{cookie:b.cookie})).json(),[]);
  await request('reports/weddings/count',{cookie:b.cookie,expected:403});
  for(const role of ['MANAGER','ADMIN']) {
    await db.user.update({where:{id:b.id},data:{role}});
    await request('reports/weddings/count',{cookie:b.cookie});
    await request('admin/accounts/count',{cookie:b.cookie,expected:role==='ADMIN'?200:403});
    await request('weddings/'+wedding.id,{cookie:b.cookie,expected:403});
  }
  await db.user.update({where:{id:b.id},data:{active:false}});
  await request('auth/me',{cookie:b.cookie,expected:401});
  await db.session.updateMany({where:{userId:a.id},data:{expiresAt:new Date(0)}});
  await request('auth/me',{cookie:a.cookie,expected:401});
});
test('PostgreSQL enforces ownership FK, normalized email and resource time exclusion',async()=>{
  await assert.rejects(db.wedding.create({data:{name:'Test',ownerId:randomUUID()}}),{code:'P2003'});
  await assert.rejects(db.$executeRaw`INSERT INTO users(email,password_hash) VALUES ('BAD@Example.Test','unused')`, e=>e.meta?.code==='23514');
  // All fixtures roll back with the rejected overlapping block.
  const id = randomUUID(), resource = randomUUID();
  let reachedOverlap = false;
  await assert.rejects(db.$transaction(async tx=>{
    await tx.$executeRaw`INSERT INTO shops(id) VALUES (${id}::uuid)`;
    await tx.$executeRaw`INSERT INTO resources(id,shop_id,name) VALUES (${resource}::uuid,${id}::uuid,'Staff')`;
    const block = (start,end)=>tx.$executeRaw`INSERT INTO resource_reservations(resource_id,block_reason,starts_at,ends_at) VALUES (${resource}::uuid,'Closed',${start}::timestamptz,${end}::timestamptz)`;
    await block('2030-01-01T10:00Z','2030-01-01T11:00Z');
    await block('2030-01-01T11:00Z','2030-01-01T12:00Z');
    reachedOverlap=true;
    await block('2030-01-01T10:30Z','2030-01-01T11:30Z');
  }), e=>reachedOverlap && e.meta?.code==='23P01');
});
