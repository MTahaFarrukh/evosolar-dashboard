import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Add it to .env (see .env.example) before seeding.`,
    );
  }
  return value;
}

async function main() {
  const adminEmail = requiredEnv("SEED_ADMIN_EMAIL").toLowerCase();
  const adminPassword = requiredEnv("SEED_ADMIN_PASSWORD");
  const clientEmail = requiredEnv("SEED_CLIENT_EMAIL").toLowerCase();
  const clientPassword = requiredEnv("SEED_CLIENT_PASSWORD");

  const adminPasswordHash = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
  });

  const client =
    (await prisma.client.findFirst({ where: { name: "Demo Client" } })) ??
    (await prisma.client.create({ data: { name: "Demo Client" } }));

  const clientPasswordHash = await bcrypt.hash(clientPassword, BCRYPT_ROUNDS);
  await prisma.user.upsert({
    where: { email: clientEmail },
    update: {},
    create: {
      email: clientEmail,
      passwordHash: clientPasswordHash,
      role: Role.CLIENT,
      clientId: client.id,
    },
  });

  console.log(`Seeded admin ${adminEmail} and client user ${clientEmail}.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
