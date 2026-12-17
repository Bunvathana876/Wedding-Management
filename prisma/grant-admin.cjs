const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();

async function grant() {
  const role = process.argv[3] ?? 'ADMIN';
  if (!['ADMIN', 'MANAGER'].includes(role)) throw new Error('Choose ADMIN or MANAGER.');
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Provide the registered email of the account you control.');
  await db.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { email },
        select: { id: true, role: true, active: true },
      });
      if (!user?.active) throw new Error('Active account not found.');
      if (user.role === role) return;
      if (user.role !== 'CUSTOMER') throw new Error('Only a customer account can be promoted.');
      await tx.user.update({
        where: { id: user.id, role: 'CUSTOMER', active: true },
        data: { role },
      });
      await tx.password_reset_tokens.deleteMany({ where: { user_id: user.id } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.audit_logs.create({
        data: { action: 'operator.grant_' + role.toLowerCase(), entity_id: user.id },
      });
    },
    { isolationLevel: 'Serializable' },
  );
  console.log(role + ' access granted. Sign in again.');
}
grant()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
