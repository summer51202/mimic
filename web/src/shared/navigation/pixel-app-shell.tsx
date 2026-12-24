"use client";

import { useTranslations } from "next-intl";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { MilestoneCelebration } from "@/features/milestones/milestone-celebration";
import { Wordmark } from "@/shared/brand/wordmark";

import { NavigationIcon } from "./navigation-icon";
import { AppNavigation } from "./app-navigation";
import { currentAppSection, quickExpenseHref } from "./app-section";
import styles from "./pixel-app-shell.module.css";

interface PixelAppShellProps {
  children: ReactNode;
}

export function PixelAppShell({ children }: PixelAppShellProps) {
  const t = useTranslations("shell");
  const nav = useTranslations("nav");
  const brandText = useTranslations("brand");
  const pathname = usePathname();
  // Import P1: the import page has its own bottom bar with the page's main action, so no floating record button.
  // The analysis page is for reading, and the button would cover its figures.
  const showsQuickAction = !["/app", "/app/personal/import", "/app/analysis"].includes(pathname);
  const currentSection = currentAppSection(pathname);
  const quickHref = quickExpenseHref(pathname, useSearchParams().toString());
  const shellRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLAnchorElement>(null);
  // The bottom clearance follows the floating button's real height (see --mimic-quick-action-clearance).
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const quick = quickRef.current;
    if (!shell || !quick || typeof ResizeObserver === "undefined") return;
    const update = () => shell.style.setProperty("--mimic-quick-action-measured", `${quick.getBoundingClientRect().height}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(quick);
    return () => { observer.disconnect(); shell.style.removeProperty("--mimic-quick-action-measured"); };
  }, [showsQuickAction]);

  return (
    <div className={styles.shell} ref={shellRef}>
      <header className={styles.topBar}>
        <Link aria-label={t("returnHome")} className={styles.wordmarkLink} href="/app">
          <Wordmark as="span" className="mimic-wordmark--dark" subtitle={brandText("speaker")} />
        </Link>
        {/* Settings left the menus when Analysis joined them; it sits here at every width. */}
        <Link aria-current={currentSection === "/app/settings" ? "page" : undefined} aria-label={nav("settings")}
          className={styles.settingsLink} href="/app/settings">
          <NavigationIcon eager name="nav-settings" size={32} />
        </Link>
      </header>
      <div className={styles.body}>
        <div className={styles.desktopOnly}>
          <AppNavigation currentSection={currentSection} variant="desktop" />
        </div>
        <main className={styles.main} data-quick-action={showsQuickAction || undefined}>{children}</main>
      </div>
      {showsQuickAction &&
        <Link className={`pixel-button ${styles.quickAction}`} data-emphasis="primary" data-focus-ring="visible" href={quickHref} ref={quickRef} scroll={quickHref.split("?")[0] !== pathname}>
          <NavigationIcon name="action-record-expense" size={32} />
          {t("record")}
        </Link>}
      <div className={styles.mobileOnly}>
        <AppNavigation currentSection={currentSection} variant="mobile" />
      </div>
      <MilestoneCelebration />
    </div>
  );
}
