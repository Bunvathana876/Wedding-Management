// Use only a local operator-owned PostgreSQL cluster, never the application's database.
// Build two fresh, uniquely named databases and drop only those successfully created here.
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

assert.ok(
  process.env.PGHOST?.startsWith('/') && !process.env.PGSERVICE,
  'Set PGHOST to a local PostgreSQL socket directory.',
);
const key = 'wm_validation_' + randomBytes(8).toString('hex');
const source = key + '_source',
  restored = key + '_restored',
  created = [];
const cmd = (program, args, input) =>
  execFileSync(program, args, { input, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 32 * 1024 * 1024 });
const sql = (db, query) =>
  cmd('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db], query).toString().trim();
const migrations = readdirSync('prisma/migrations')
  .filter((n) => /^[0-9]{3}_/.test(n))
  .sort();
assert.equal(migrations.length, 16);
const migrate = (name) => sql(source, readFileSync('prisma/migrations/' + name + '/migration.sql'));
const tables = (db) =>
  sql(db, "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1").split('\n');
function signature(db, names) {
  return sql(
    db,
    names
      .map(
        (name) =>
          "SELECT count(*),md5(coalesce(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text),'')) FROM \"" +
          name +
          '" t;',
      )
      .join('\n'),
  );
}
try {
  for (const db of [source, restored]) {
    cmd('createdb', ['-T', 'template0', db]);
    created.push(db);
  }
  migrations.slice(0, 7).forEach(migrate);
  sql(
    source,
    `
 INSERT INTO users(email,password_hash) VALUES('study@example.test','no-login') RETURNING id AS owner \\gset
 INSERT INTO weddings(owner_id,name) VALUES(:'owner','អាពាហ៍ពិពាហ៍') RETURNING id AS wid \\gset
 INSERT INTO tasks(wedding_id,title,due_on) VALUES(:'wid','ផ្កា','2035-02-05');
 INSERT INTO guests(wedding_id,name) VALUES(:'wid','វិសាល') RETURNING id AS guest \\gset
 INSERT INTO invitations(guest_id,token_digest,expires_at,response,responded_at) VALUES(:'guest',repeat('a',64),'2035-02-06','ATTENDING',now());
 INSERT INTO budgets(wedding_id,total_usd) VALUES(:'wid',5000);
 INSERT INTO allocations(wedding_id,category,amount_usd) VALUES(:'wid','តន្ត្រី',300) RETURNING id AS allocation \\gset
 INSERT INTO events(wedding_id,name,starts_at,ends_at) VALUES(:'wid','Ceremony','2035-02-07 02:00Z','2035-02-07 03:00Z') RETURNING id AS eid \\gset
 INSERT INTO shops(published) VALUES(true) RETURNING id AS shop \\gset
 INSERT INTO packages(shop_id,advertised_usd) VALUES(:'shop',200) RETURNING id AS pkg \\gset
 INSERT INTO resources(shop_id,name) VALUES(:'shop','Band') RETURNING id AS resource \\gset
 INSERT INTO package_resources VALUES(:'pkg',:'resource',:'shop');
 INSERT INTO bookings(event_id,package_id,resource_id,starts_at,ends_at,status,agreed_usd,confirmed_at,offer_expires_at)
 VALUES(:'eid',:'pkg',:'resource','2035-02-07 02:00Z','2035-02-07 03:00Z','CONFIRMED',149.95,now(),'2035-01-01') RETURNING id AS bid \\gset
 INSERT INTO resource_reservations(resource_id,booking_id,starts_at,ends_at) SELECT resource_id,id,starts_at,ends_at FROM bookings;
 INSERT INTO expenses(allocation_id,booking_id,note,amount_usd,spent_on) VALUES(:'allocation',:'bid','Deposit',10.20,'2026-12-02');
 INSERT INTO audit_logs(actor_id,entity_id,action) VALUES(:'owner',:'wid','legacy.activity');
 `,
  );
  const names = tables(source);
  assert.equal(names.length, 27);
  const counts = sql(source, names.map((n) => 'SELECT count(*) FROM "' + n + '";').join('\n'));
  migrations.slice(7).forEach(migrate);
  assert.equal(sql(source, names.map((n) => 'SELECT count(*) FROM "' + n + '";').join('\n')), counts);
  assert.equal(
    sql(
      source,
      `SELECT w.name,g.name,i.response,t.title,b.agreed_usd,e.amount_usd FROM weddings w JOIN guests g ON g.wedding_id=w.id
 JOIN invitations i ON i.guest_id=g.id JOIN tasks t ON t.wedding_id=w.id CROSS JOIN bookings b JOIN resource_reservations r ON r.booking_id=b.id JOIN expenses e ON e.booking_id=b.id`,
    ),
    'អាពាហ៍ពិពាហ៍|វិសាល|ATTENDING|ផ្កា|149.95|10.20',
  );
  sql(
    source,
    `UPDATE users SET display_name='សុភា',preferred_locale='km';
 INSERT INTO booking_history(actor_id,booking_id,to_status) SELECT users.id,bookings.id,'CONFIRMED' FROM users CROSS JOIN bookings;`,
  );
  assert.equal(
    sql(
      source,
      'SELECT deposit, table_id IS NULL, assigned_to IS NULL FROM expenses CROSS JOIN guests CROSS JOIN tasks',
    ),
    'f|t|t',
  );
  sql(
    source,
    `INSERT INTO seating_tables(wedding_id,name,capacity) SELECT id,'Family',6 FROM weddings;
 UPDATE guests SET table_id=(SELECT id FROM seating_tables);
 UPDATE expenses SET deposit=true;
 INSERT INTO users(email,password_hash) VALUES('partner@example.test','no-login');
 INSERT INTO wedding_shares(wedding_id,partner_id,can_edit)
 SELECT weddings.id,users.id,true FROM weddings CROSS JOIN users WHERE email='partner@example.test';
 UPDATE tasks SET assigned_to='PARTNER';`,
  );
  assert.equal(sql(source, 'select count(*) from events where show_on_invitation'), '0');
  sql(source, "insert into invitation_settings(wedding_id,theme) select id,'floral' from weddings");
  sql(source, "insert into guest_passes(guest_id,token_digest,issued_at,expires_at) select id,'sample',now(),now()+interval '1 day' from guests");
  sql(source, "insert into guest_checkins(guest_id,checked_in_by,method) select guests.id,owner_id,'QR' from guests join weddings on weddings.id=guests.wedding_id");
  const upgraded = tables(source);
  assert.equal(upgraded.length, 32);
  const dump = cmd('pg_dump', ['-Fc', '--no-owner', '--no-privileges', '-d', source]);
  cmd('pg_restore', ['--exit-on-error', '--no-owner', '--no-privileges', '-d', restored], dump);
  assert.deepEqual(tables(restored), upgraded);
  assert.equal(sql(restored, "SELECT count(*) FROM invitations WHERE token_digest=repeat('a',64) AND response='ATTENDING' AND revoked_at IS NULL"), '1');
  assert.equal(sql(restored, "SELECT count(*) FROM guests g JOIN seating_tables t ON t.id=g.table_id WHERE t.capacity=6"), '1');
  assert.equal(sql(restored, 'SELECT count(*) FROM expenses WHERE deposit'), '1');
  assert.equal(signature(restored, upgraded), signature(source, upgraded));
  assert.equal(sql(restored, "SELECT count(*) FROM audit_logs WHERE action='booking.confirmed'"), '1');
  assert.equal(
    sql(
      restored,
      `INSERT INTO booking_history(booking_id,to_status) SELECT id,'COMPLETED' FROM bookings;
 SELECT count(*) FROM audit_logs WHERE action='booking.completed';`,
    ),
    '1',
  );
  assert.equal(
    sql(
      restored,
      `SELECT count(*) FROM pg_constraint WHERE conrelid='resource_reservations'::regclass AND contype='x'`,
    ),
    '1',
  );
  console.log(
    'Passed populated 007 → 016 upgrade, custom-format backup, 32 restored table checksums, booking audit trigger and reservation exclusion.',
  );
} finally {
  for (const db of created) cmd('dropdb', [db]);
}
