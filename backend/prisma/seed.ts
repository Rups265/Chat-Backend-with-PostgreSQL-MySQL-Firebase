import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
}

const SEED_USERS: readonly SeedUser[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'alice@fintech.io',
    displayName: 'Alice Johnson',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'bob@fintech.io',
    displayName: 'Bob Smith',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'charlie@fintech.io',
    displayName: 'Charlie Patel',
  },
];

async function main(): Promise<void> {
  for (const user of SEED_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { displayName: user.displayName },
      create: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
    });
  }
  process.stdout.write(`Seeded ${SEED_USERS.length} users successfully.\n`);
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Seed failed: ${message}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
