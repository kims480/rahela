/* Production-safe start-up data. It never deletes anything and never adds sample data.
   On an empty database it creates the first platform admin, so someone can sign in and set everything else up
   in the web console (Ops > Settings, Ops > Data manager).

     BOOTSTRAP_ADMIN_PHONE     +968XXXXXXXX (required to create the admin)
     BOOTSTRAP_ADMIN_NAME      shown in the console (default "Platform admin")
     BOOTSTRAP_ADMIN_USERNAME  optional, for password sign-in
     BOOTSTRAP_ADMIN_PASSWORD  optional, at least 8 characters with a letter and a digit

   Sample data for local development lives in demo-seed.ts (npm run seed:demo). */
import { PrismaClient } from '@prisma/client';
import { asOmanPhone, hashPassword, PASSWORD_RULE, USERNAME_RULE } from '../src/auth/password';

const prisma = new PrismaClient();

async function main() {
  const admins = await prisma.user.count({ where: { role: 'ADMIN', active: true } });
  if (admins > 0) return console.log(`Bootstrap: ${admins} active admin account(s) already exist, nothing to do.`);
  const phone = asOmanPhone(process.env.BOOTSTRAP_ADMIN_PHONE ?? '');
  if (!phone) return console.log('Bootstrap: no admin yet. Set BOOTSTRAP_ADMIN_PHONE (and optionally BOOTSTRAP_ADMIN_USERNAME/PASSWORD) and run it again.');
  const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase() || null;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
  if (username && !USERNAME_RULE.test(username)) throw new Error('BOOTSTRAP_ADMIN_USERNAME: 3-30 letters, digits, dot, dash or underscore');
  if (password && !PASSWORD_RULE.test(password)) throw new Error('BOOTSTRAP_ADMIN_PASSWORD: at least 8 characters with a letter and a digit');
  const user = await prisma.user.upsert({
    where: { phone },
    update: { role: 'ADMIN', active: true, ...(username ? { username } : {}) },
    create: { phone, name: process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Platform admin', role: 'ADMIN', username },
  });
  if (password) {
    const passwordHash = await hashPassword(password);
    await prisma.credential.upsert({ where: { userId: user.id }, update: { passwordHash, failed: 0, lockedUntil: null }, create: { userId: user.id, passwordHash } });
  }
  console.log(`Bootstrap: admin ${phone}${username ? ` (${username})` : ''} is ready${password ? ' with a password' : ''}.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
