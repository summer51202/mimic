import type { ButtonHTMLAttributes } from "react";

export type PixelButtonEmphasis = "primary" | "secondary" | "danger" | "ghost";

type PixelButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** V12: every call site states its level (primary / secondary / danger / ghost); there is no default. */
  emphasis: PixelButtonEmphasis;
  iconOnlyLabel?: string;
};

export function PixelButton({
  className,
  emphasis,
  iconOnlyLabel,
  ...props
}: PixelButtonProps) {
  const classes = ["pixel-button", className].filter(Boolean).join(" ");

  return (
    <button
      {...props}
      aria-label={iconOnlyLabel ?? props["aria-label"]}
      className={classes}
      data-emphasis={emphasis}
      data-focus-ring="visible"
      data-icon-only={iconOnlyLabel ? "true" : undefined}
    />
  );
}
