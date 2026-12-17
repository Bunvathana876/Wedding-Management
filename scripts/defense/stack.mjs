import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
if (args.some((s) => !['--fresh', '--build', '--stop'].includes(s))) throw Error('Unknown demo option');
const file = '.defense/access.json';
process.umask(0o077);
mkdirSync('.defense', { recursive: true, mode: 0o700 });
if (!lstatSync('.defense').isDirectory()) throw Error('Expected a private directory');
chmodSync('.defense', 0o700);
const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
const startNew = !previous || args.includes('--fresh');
const next = startNew
  ? {
      version: 1,
      round: randomBytes(8).toString('hex'),
      dbPassword: randomBytes(24).toString('hex'),
    }
  : previous;
function compose(config, command, capture = false) {
  if (!/^[a-f0-9]{16}$/.test(config.round) || !/^[a-f0-9]{48}$/.test(config.dbPassword))
    throw Error('Invalid demo configuration.');
  const result = spawnSync(
    'docker',
    [
      'compose',
      '-p',
      config.version === 1 ? 'wedding-defense-' + config.round : 'wedding-defense',
      '-f',
      'compose.defense.yaml',
      '--env-file',
      '.env.example',
      ...command,
    ],
    {
      env: { ...process.env, DEFENSE_DB_PASSWORD: config.dbPassword, DEFENSE_ROUND: config.round },
      stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
      encoding: 'utf8',
    },
  );
  if (result.status !== 0) throw new Error('Defense Docker command failed. Check Docker and port 3020.');
  return result.stdout;
}
async function healthy() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const res = await fetch('http://localhost:3020/api/health', { signal: AbortSignal.timeout(1500) });
      if (res.ok && (await res.json()).status === 'ok') return;
    } catch {
      /* Web proxy is still starting. */
    }
    await sleep(1000);
  }
  throw new Error('Demo did not become healthy on port 3020.');
}
if (args.includes('--stop')) {
  if (previous) compose(previous, ['down']);
  console.log('Defense stopped. The database is retained.');
} else {
  compose(next, ['config', '--quiet']);
  const image = spawnSync('docker', ['image', 'inspect', 'wedding-management:downloads-defense'], { stdio: 'ignore' });
  if (!previous || args.includes('--build') || image.status !== 0) compose(next, ['build', 'migrate']);
  // Do not carry sessions, API connection pools or web processes between rounds.
  if (startNew && previous) compose(previous, ['down']);
  try {
    compose(next, ['up', '-d', '--no-build']);
    await healthy();
    if (startNew) {
      const data = compose(next, ['exec', '-T', 'api', 'node', 'scripts/defense/seed.mjs'], true);
      Object.assign(next, JSON.parse(data));
      const temp = '.defense/' + next.round + '.tmp';
      writeFileSync(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
      if (previous)
        writeFileSync('.defense/' + previous.round + '.json', JSON.stringify(previous), { mode: 0o600 });
      renameSync(temp, file);
    }
  } catch (error) {
    if (startNew) {
      compose(next, ['down']);
      if (previous) compose(previous, ['up', '-d', '--no-build']);
    }
    throw error;
  }
  console.log('Wedding Management · ការគ្រប់គ្រងអាពាហ៍ពិពាហ៍');
  console.log('http://localhost:3020/km   http://localhost:3020/en');
  console.log('Ceremony / ពិធី  ' + next.day + '  09:00–11:30 UTC+7');
  if (Date.parse(next.expiresAt) <= Date.now())
    console.warn('Offers have expired. Run npm run demo -- --fresh.');
  console.log('Check the starting state with npm run demo:check. Open the demo with npm run demo:open.');
  console.log('Keep .defense/ private. It contains local test credentials and the guest invitation.');
}
