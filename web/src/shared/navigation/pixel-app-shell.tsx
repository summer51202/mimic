"use client";

import { useTranslations } from "next-intl";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { MilestoneCelebration } from "@/features/milestones/milestone-celebration";
import { Wordmark } from "@/shared/brand/wordmark";
import { MimikuBuddy } from "@/shared/buddy/mimiku-buddy";

import { NavigationIcon } from "./navigation-icon";
import { AppNavigation } from "./app-navigation";
import { currentAppSection, quickExpenseHref, showsBuddy, showsFloatingRecord } from "./app-section";
import { QuickActionContext, type RegisterQuickAction } from "./quick-action";
import { useHideOnScroll } from "./use-hide-on-scroll";
import styles from "./pixel-app-shell.module.css";

interface PixelAppShellProps {
  children: ReactNode;
}

export function PixelAppShell({ children }: PixelAppShellProps) {
  const t = useTranslations("shell");
  const nav = useTranslations("nav");
  const brandText = useTranslations("brand");
  const pathname = usePathname();
  const showsQuickAction = showsFloatingRecord(pathname);
  const currentSection = currentAppSection(pathname);
  const quickHref = quickExpenseHref(pathname, useSearchParams().toString());
  const shellRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Set by a chest page that can open its own record dialog; everywhere else the button is a link.
  const [quickOpen, setQuickOpen] = useState<(() => void) | null>(null);
  const registerQuickAction = useCallback<RegisterQuickAction>((open) => {
    setQuickOpen(() => open);
    return () => setQuickOpen((current) => (current === open ? null : current));
  }, []);
  const opensHere = quickOpen !== null;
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
  }, [showsQuickAction, opensHere]);

  // Mimiku stands on the mobile menu, which is taller where its labels take two lines. Whole pixels keep the art sharp.
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const menu = menuRef.current?.firstElementChild;
    if (!shell || !menu || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      shell.style.setProperty("--mimic-bottom-menu-measured", `${Math.ceil(menu.getBoundingClientRect().height)}px`);
    });
    observer.observe(menu);
    return () => observer.disconnect();
  }, []);

  const quickAway = useHideOnScroll(showsQuickAction, quickRef) || undefined;
  const quickLabel = <><NavigationIcon name="action-record-expense" size={32} />{t("record")}</>;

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
        <main className={styles.main} data-quick-action={showsQuickAction || undefined}>
          <QuickActionContext value={registerQuickAction}>{children}</QuickActionContext>
        </main>
      </div>
      {showsQuickAction && (quickOpen
        ? <button className={`pixel-button ${styles.quickAction}`} data-away={quickAway} data-emphasis="primary" data-focus-ring="visible" ref={(node) => { quickRef.current = node; }} type="button"
            // Safari does not focus a clicked button; the dialog gives focus back to whatever had it.
            onClick={(event) => { event.currentTarget.focus(); quickOpen(); }}>
            {quickLabel}
          </button>
        : <Link className={`pixel-button ${styles.quickAction}`} data-away={quickAway} data-emphasis="primary" data-focus-ring="visible" href={quickHref} ref={(node) => { quickRef.current = node; }} scroll={quickHref.split("?")[0] !== pathname}>
            {quickLabel}
          </Link>)}
      {showsBuddy(pathname) && <MimikuBuddy />}
      <div className={styles.mobileOnly} ref={menuRef}>
        <AppNavigation currentSection={currentSection} variant="mobile" />
      </div>
      <MilestoneCelebration />
    </div>
  );
}
