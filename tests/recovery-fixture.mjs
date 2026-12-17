import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

export function localOnly() {
  if (
    process.env.RECOVERY_RELAY_URL ||
    !['127.0.0.1', 'localhost'].includes(new URL(process.env.WEB_ORIGIN).hostname)
  )
    throw new Error('Recovery tests need localhost with external delivery turned off.');
}
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export async function mail(email) {
  const path = join(tmpdir(), 'wm-recovery-' + process.getuid(), hash(email) + '.json');
  for (let i = 0; i < 100; i++) {
    try {
      if (process.env.TEST_MAIL_CONTAINER === '1') {
        try {
          return execFileSync(
            'docker',
            ['compose', 'exec', '-T', 'api', 'node', 'prisma/local-mail.cjs', email],
            { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
          )
            .trim()
            .split('\n')
            .at(-1);
        } catch {
          await wait(120);
          continue;
        }
      }
      const message = JSON.parse(await readFile(path, 'utf8'));
      await unlink(path);
      return message.text.split('\n').at(-1);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    await wait(40);
  }
  throw new Error('No local message for the fixture. Run this test on the API host.');
}
