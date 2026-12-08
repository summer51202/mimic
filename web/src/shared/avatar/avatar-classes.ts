import { z } from "zod";

import { sceneAssetRoot } from "@/shared/scene/geometry";

// Phase Avatar. Purely cosmetic: a class only changes how a member looks.
export const avatarClasses = [
  "warrior",
  "mage",
  "ranger",
  "rogue",
  "alchemist",
  "bard",
  "cartographer",
  "physician",
] as const;

export type AvatarClass = (typeof avatarClasses)[number];

export function isAvatarClass(value: unknown): value is AvatarClass {
  return avatarClasses.some((avatarClass) => avatarClass === value);
}

/**
 * Contract field for `avatar_class`: required. `null` or a value this build does not
 * know means "not chosen".
 */
export const avatarClassFieldSchema = z
  .string()
  .nullable()
  .transform((value): AvatarClass | null => (isAvatarClass(value) ? value : null));

/** Shown before a class is chosen. Not a class: the class picker never offers it. */
export const avatarPlaceholderSrc = `${sceneAssetRoot}/avatars/placeholder-portrait.png`;

export const avatarPortraitSrc = (avatarClass: AvatarClass) =>
  `${sceneAssetRoot}/avatars/${avatarClass}-portrait.png`;
