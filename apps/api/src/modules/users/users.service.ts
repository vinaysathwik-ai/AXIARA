import type { UpdateProfileInput, UserDTO } from "@recallx/shared";
import { prisma } from "../../lib/prisma.js";
import { toUserDTO } from "../auth/auth.service.js";

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<UserDTO> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.themePreference !== undefined
        ? { themePreference: input.themePreference }
        : {}),
    },
  });
  return toUserDTO(user);
}

export async function getUserProfile(userId: string): Promise<UserDTO | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user ? toUserDTO(user) : null;
}
