"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";

import type { AppReadState } from "@/shared/api/read-state";
import { MimikuState } from "@/shared/brand/mimiku-state";
import { PixelButton } from "@/shared/ui/pixel-button";
import { PixelFrame } from "@/shared/ui/pixel-frame";

import styles from "./app-route-state.module.css";

type AppRouteStateVariant = AppReadState | "loading";

interface AppRouteStateProps {
  variant: AppRouteStateVariant;
  onRetry?: () => void;
  returnHref?: string;
}

export function AppRouteState({
  variant,
  onRetry,
  returnHref,
}: AppRouteStateProps) {
  const t = useTranslations("routeState");

  return (
    <section
      aria-labelledby="app-route-state-title"
      className={styles.page}
      role={variant === "loading" ? "status" : "alert"}
    >
      <PixelFrame className={styles.frame} variant="treasury">
        {/* Was 160 px, and 112 px at ≤ 32rem: desktop × 1 (123 px tall) at both. */}
        <MimikuState
          className={styles.mimiku}
          label={t("alt")}
          sizes={[{ variant: "desktop", scale: 1 }]}
          state="serious"
        />
        <div className={styles.copy}>
          {/* The recovery-log kicker belongs to failures; a route that is still loading has nothing to recover. */}
          {variant === "loading" ? null : <p className={styles.kicker}>{t("kicker")}</p>}
          <h1 id="app-route-state-title">{t(`${variant}.title`)}</h1>
          <p>{t(`${variant}.message`)}</p>
          {onRetry || returnHref ? (
            <div className={styles.actions}>
              {onRetry ? (
                <PixelButton emphasis="secondary" onClick={onRetry} type="button">
                  {t("retry")}
                </PixelButton>
              ) : null}
              {returnHref ? (
                <Link data-emphasis="secondary" className="pixel-button" href={returnHref}>
                  {t("return")}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </PixelFrame>
    </section>
  );
}
