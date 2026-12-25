import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const email = "demo@recallx.local";
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Seed user already exists: ${email}`);
    return;
  }

  const passwordHash = await argon2.hash("RecallX2026!", {
    type: argon2.argon2id,
  });

  await prisma.user.create({
    data: {
      name: "Demo Learner",
      email,
      passwordHash,
      themePreference: "LIGHT",
    },
  });

  console.log(`Created demo account: ${email} / RecallX2026!`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
