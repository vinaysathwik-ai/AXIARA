import crypto from "node:crypto";
import argon2 from "argon2";
import type { User } from "@prisma/client";
import type { LoginInput, RegisterInput, UserDTO } from "@recallx/shared";
import { prisma } from "../../lib/prisma.js";
import { env } from "../../config/env.js";
import { ConflictError, UnauthorizedError } from "../../lib/errors.js";

export function toUserDTO(user: User): UserDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    themePreference: user.themePreference,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

async function createSession(
  userId: string,
  meta: { userAgent?: string; ipAddress?: string },
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(
    Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 500),
      ipAddress: meta.ipAddress?.slice(0, 100),
    },
  });

  return { token, expiresAt };
}

export async function registerUser(
  input: RegisterInput,
  meta: { userAgent?: string; ipAddress?: string },
): Promise<{ user: UserDTO; sessionToken: string; expiresAt: Date }> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError("An account with this email already exists.");
  }

  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
    },
  });

  const session = await createSession(user.id, meta);
  return {
    user: toUserDTO(user),
    sessionToken: session.token,
    expiresAt: session.expiresAt,
  };
}

export async function loginUser(
  input: LoginInput,
  meta: { userAgent?: string; ipAddress?: string },
): Promise<{ user: UserDTO; sessionToken: string; expiresAt: Date }> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  const valid = await argon2.verify(user.passwordHash, input.password);
  if (!valid) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  const session = await createSession(user.id, meta);
  return {
    user: toUserDTO(user),
    sessionToken: session.token,
    expiresAt: session.expiresAt,
  };
}

export async function getSessionWithUser(
  token: string,
): Promise<{ sessionId: string; user: UserDTO } | null> {
  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return {
    sessionId: session.id,
    user: toUserDTO(session.user),
  };
}

export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  await prisma.session.deleteMany({ where: { tokenHash } });
}
