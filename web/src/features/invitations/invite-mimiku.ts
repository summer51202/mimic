import type { MimikuSize } from "@/shared/brand/mimiku-state";

/** Invite heroes were 192 px wide at every width: phone × 2 (200 px tall). */
export const inviteMimikuSizes = [
  { variant: "phone", scale: 2 },
] as const satisfies readonly MimikuSize[];
