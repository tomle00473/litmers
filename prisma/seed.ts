import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import {
  AuthCredential,
  CredentialType,
  PrismaClient,
} from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is required to run the seed. Check your environment variables.",
  );
}

const pool = new Pool({ connectionString: databaseUrl });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const QA_EMAIL = process.env.QA_SEED_EMAIL ?? "qa@litmers.test";
const QA_NAME = process.env.QA_SEED_NAME ?? "Litmers QA";
const QA_PASSWORD = process.env.QA_SEED_PASSWORD ?? "LitmersQA!123";
const BCRYPT_ROUNDS = parseSaltRounds(
  process.env.QA_SEED_BCRYPT_ROUNDS ?? "12",
);

type CredentialSecrets = {
  hash: string;
  salt: string;
  changed: boolean;
};

function parseSaltRounds(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 4) {
    throw new Error(
      `QA_SEED_BCRYPT_ROUNDS must be a number >= 4 (received "${value}")`,
    );
  }
  return Math.floor(parsed);
}

async function resolveCredentialSecrets(
  existing?: AuthCredential | null,
): Promise<CredentialSecrets> {
  if (existing) {
    const matches = await bcrypt.compare(QA_PASSWORD, existing.secretHash);
    if (matches) {
      return {
        hash: existing.secretHash,
        salt: existing.secretSalt,
        changed: false,
      };
    }
  }

  const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
  const hash = await bcrypt.hash(QA_PASSWORD, salt);

  return { hash, salt, changed: true };
}

async function seedQaAccount(): Promise<void> {
  const existingUser = await prisma.user.findUnique({
    where: { email: QA_EMAIL },
  });

  const existingCredential = existingUser
    ? await prisma.authCredential.findUnique({
      where: {
        userId_credentialType: {
          userId: existingUser.id,
          credentialType: CredentialType.PASSWORD,
        },
      },
    })
    : null;

  const secrets = await resolveCredentialSecrets(existingCredential ?? null);
  const needsPasswordUpdate =
    !existingUser || secrets.changed || !existingUser.passwordHash;

  const user = existingUser
    ? await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        name: QA_NAME,
        ...(needsPasswordUpdate ? { passwordHash: secrets.hash } : {}),
      },
    })
    : await prisma.user.create({
      data: {
        email: QA_EMAIL,
        name: QA_NAME,
        passwordHash: secrets.hash,
      },
    });

  await prisma.authCredential.upsert({
    where: {
      userId_credentialType: {
        userId: user.id,
        credentialType: CredentialType.PASSWORD,
      },
    },
    update: {
      secretHash: secrets.hash,
      secretSalt: secrets.salt,
    },
    create: {
      userId: user.id,
      credentialType: CredentialType.PASSWORD,
      secretHash: secrets.hash,
      secretSalt: secrets.salt,
    },
  });

  console.log(`[seed] QA login ready → ${QA_EMAIL} / ${QA_PASSWORD}`);
}

async function main(): Promise<void> {
  await seedQaAccount();
}

main()
  .catch((error) => {
    console.error("[seed] Failed to provision QA login", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
