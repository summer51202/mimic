import Image from "next/image";

import { avatarPlaceholderSrc, avatarPortraitSrc, type AvatarClass } from "@/shared/avatar/avatar-classes";

import styles from "./avatar-slot.module.css";

/**
 * A class portrait, or the hooded traveller placeholder when no class is chosen. With `alt`
 * omitted the portrait is decorative; the placeholder is always `aria-hidden` (callers keep
 * their own no-class text, such as `avatar.rosterAltNone`).
 */
export function AvatarPortrait({ avatarClass, size, alt = "" }: {
  avatarClass: AvatarClass | null | undefined;
  size: 48 | 96;
  alt?: string;
}) {
  if (!avatarClass) {
    return (
      <Image
        alt=""
        aria-hidden="true"
        className={styles.portrait}
        data-avatar-slot="empty"
        data-pixel-avatar
        height={size}
        src={avatarPlaceholderSrc}
        unoptimized
        width={size}
      />
    );
  }
  return (
    <Image
      alt={alt}
      className={styles.portrait}
      data-avatar-slot={avatarClass}
      data-pixel-avatar
      height={size}
      src={avatarPortraitSrc(avatarClass)}
      unoptimized
      width={size}
    />
  );
}
