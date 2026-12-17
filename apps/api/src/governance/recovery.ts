import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { Database } from '../database';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export function recoveryTransport() {
  const origin = new URL(process.env.WEB_ORIGIN!);
  const url = process.env.RECOVERY_RELAY_URL;
  const secret = process.env.RECOVERY_RELAY_SECRET;
  if (!url && !secret && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) return 'local';
  if (
    url &&
    URL.canParse(url) &&
    new URL(url).protocol === 'https:' &&
    secret &&
    origin.protocol === 'https:'
  )
    return 'relay';
  return 'disabled';
}

async function deliver(email: string, locale: string, token: string) {
  const link = process.env.WEB_ORIGIN + '/' + locale + '/recover#' + token;
  const km = locale === 'km';
  const message = {
    to: email,
    subject: km ? 'កំណត់ពាក្យសម្ងាត់ថ្មី' : 'Reset your Wedding Management password',
    text:
      (km
        ? 'តំណនេះផុតកំណត់ក្នុងរយៈពេល ៣០ នាទី។ ប្រសិនបើអ្នកមិនបានស្នើសុំ សូមមិនអើពើ។'
        : 'This link expires in 30 minutes. Ignore this message if you did not request it.') +
      '\n\n' +
      link,
  };
  if (recoveryTransport() === 'local') {
    const uid = process.getuid!();
    const folder = join(tmpdir(), 'wm-recovery-' + uid);
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const info = await lstat(folder);
    if (!info.isDirectory() || info.uid !== uid || info.mode & 0o077) throw new Error('Unsafe mailbox');
    const temp = join(folder, randomBytes(20).toString('hex'));
    await writeFile(temp, JSON.stringify(message), { flag: 'wx', mode: 0o600 });
    await rename(temp, join(folder, digest(email) + '.json'));
    return;
  }
  if (recoveryTransport() !== 'relay') throw new Error('Missing transport');
  const result = await fetch(process.env.RECOVERY_RELAY_URL!, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.RECOVERY_RELAY_SECRET,
    },
    body: JSON.stringify(message),
  });
  if (!result.ok) throw new Error('Rejected by relay');
}

export async function issueRecovery(db: Database, email: string, locale: string) {
  const token = randomBytes(32).toString('hex');
  const hash = digest(token);
  const issued = await db.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM users WHERE email=${email} AND active FOR UPDATE`;
    if (!user) return false;
    await tx.password_reset_tokens.deleteMany({ where: { user_id: user.id } });
    await tx.$executeRaw`INSERT INTO password_reset_tokens(user_id,digest,issued_at,expires_at)
      SELECT ${user.id}::uuid,${hash},statement_timestamp(),statement_timestamp()+interval '30 minutes'`;
    await tx.audit_logs.create({ data: { action: 'account.recovery_requested', entity_id: user.id } });
    return true;
  });
  if (!issued) return;
  try {
    await deliver(email, locale, token);
  } catch {
    await db.password_reset_tokens.deleteMany({ where: { digest: hash } });
    Logger.error('Reset delivery failed. Check the configured mail transport.', 'Recovery');
  }
}
