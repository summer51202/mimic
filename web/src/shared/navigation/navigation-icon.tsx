"use client";

import Image from "next/image";

/** `eager` for first-screen icons (navigation, task cards); everything else keeps lazy loading. */
export function NavigationIcon({ name, size, eager = false }: { name: string; size: 32 | 48; eager?: boolean }) {
  return (
    <Image
      src={`/pixel-ui/v1/icons/ui/${name}.png`}
      width={size}
      height={size}
      unoptimized
      loading={eager ? "eager" : undefined}
      alt=""
      aria-hidden="true"
      onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
    />
  );
}
