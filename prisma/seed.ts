import { memberPermissions } from '../packages/shared/src/permissions.js';
import { prisma } from '../apps/server/src/database/client.js';
import { hashPassword } from '../apps/server/src/modules/auth.js';

function readPassword(variable: string) {
  const value = process.env[variable];
  if (!value || value.length < 8 || value.length > 128) {
    throw new Error(`${variable} must contain 8 to 128 characters.`);
  }
  return value;
}

async function seed() {
  const adminPassword = readPassword('DEMO_ADMIN_PASSWORD');
  const memberPassword = readPassword('DEMO_MEMBER_PASSWORD');
  const adminHash = await hashPassword(adminPassword);
  const memberHash = await hashPassword(memberPassword);

  await prisma.$transaction(async (tx) => {
    const administrator = await tx.role.upsert({
      where: { systemKey: 'administrator' }, update: {},
      create: { systemKey: 'administrator', name: 'Administrator', description: 'Full task and comment access and exclusive administration access.' },
    });
    const member = await tx.role.upsert({
      where: { systemKey: 'member' }, update: {},
      create: {
        systemKey: 'member', name: 'Member', description: 'Default team access to tasks and comments.',
        permissions: { create: memberPermissions.map((key) => ({ key })) },
      },
    });

    const accounts = [
      { id: 'demo-administrator', name: 'Demo Administrator', email: 'admin@example.com', passwordHash: adminHash, roleId: administrator.id },
      { id: 'demo-member', name: 'Demo Member', email: 'member@example.com', passwordHash: memberHash, roleId: member.id },
    ];
    await tx.user.createMany({ data: accounts, skipDuplicates: true });

    const columns = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'];
    await tx.column.createMany({ data: columns.map((name, position) => ({ name, position })), skipDuplicates: true });
  });
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Database seed failed.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
