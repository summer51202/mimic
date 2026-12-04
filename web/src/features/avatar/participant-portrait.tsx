import { useTranslations } from "next-intl";

import type { AvatarClass } from "@/shared/avatar/avatar-classes";

import { AvatarPortrait } from "./avatar-portrait";
import slot from "./avatar-slot.module.css";

/**
 * A participant's 48px portrait for the chest boards, with the same screen-reader text
 * as the group roster: the class name when chosen, otherwise the empty slot plus a
 * visually hidden "no class yet".
 */
export function ParticipantPortrait({ name, avatarClass }: { name: string; avatarClass: AvatarClass | null | undefined }) {
  const avatar = useTranslations("avatar");
  if (avatarClass) {
    return (
      <AvatarPortrait
        alt={avatar("rosterAlt", { name, class: avatar(`class.${avatarClass}`) })}
        avatarClass={avatarClass}
        size={48}
      />
    );
  }
  return (
    <>
      <AvatarPortrait avatarClass={null} size={48} />
      <span className={slot.visuallyHidden}>{avatar("rosterAltNone", { name })}</span>
    </>
  );
}
