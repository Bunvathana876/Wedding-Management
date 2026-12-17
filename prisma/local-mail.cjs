// Operator-only access to a development mailbox. Never exposed as a web route.
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const email = process.argv[2]?.trim().toLowerCase();
if (
  !email ||
  process.env.RECOVERY_RELAY_URL ||
  !['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.WEB_ORIGIN).hostname)
)
  throw new Error('Use a local test email address on the development server.');
const file = createHash('sha256').update(email).digest('hex') + '.json';
const message = JSON.parse(readFileSync(join(tmpdir(), 'wm-recovery-' + process.getuid(), file), 'utf8'));
console.log(message.text);
