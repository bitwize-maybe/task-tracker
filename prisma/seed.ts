import { defaultColumnNames } from '../packages/shared/src/types.js';
import { memberPermissions, permissionKeys } from '../packages/shared/src/permissions.js';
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
    const projectId = 'demo-project';
    const ownerId = 'demo-administrator';
    const memberId = 'demo-member';
    await tx.project.upsert({
      where: { id: projectId }, update: {}, create: { id: projectId, name: 'Demo Project' },
    });
    const owner = await tx.role.upsert({
      where: { projectId_systemKey: { projectId, systemKey: 'owner' } }, update: {},
      create: {
        projectId, systemKey: 'owner', name: 'Owner',
        permissions: { create: permissionKeys.map((key) => ({ key })) },
      },
    });
    const member = await tx.role.upsert({
      where: { projectId_systemKey: { projectId, systemKey: 'member' } }, update: {},
      create: {
        projectId, systemKey: 'member', name: 'Member',
        permissions: { create: memberPermissions.map((key) => ({ key })) },
      },
    });

    await tx.user.createMany({
      data: [
        { id: ownerId, name: 'Demo Administrator', email: 'admin@example.com', passwordHash: adminHash },
        { id: memberId, name: 'Demo Member', email: 'member@example.com', passwordHash: memberHash },
      ],
      skipDuplicates: true,
    });
    await tx.membership.createMany({
      data: [
        { projectId, userId: ownerId, roleId: owner.id },
        { projectId, userId: memberId, roleId: member.id },
      ],
      skipDuplicates: true,
    });
    await tx.column.createMany({
      data: defaultColumnNames.map((name, position) => ({ projectId, name, position })),
      skipDuplicates: true,
    });
  });
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Database seed failed.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
