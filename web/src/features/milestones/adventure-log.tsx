"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { appFetch } from "@/shared/api/app-fetch";
import { milestonePageSchema, type MilestoneItem, type MilestonePage } from "@/shared/api/milestone-contracts";
import { nowrapDate } from "@/shared/i18n/nowrap-date";
import { NavigationIcon } from "@/shared/navigation/navigation-icon";
import { PixelButton } from "@/shared/ui/pixel-button";

import { useOnline } from "../personal-expenses/use-online";
import { milestoneKindView } from "./milestone-kinds";
import styles from "./adventure-log.module.css";

/** YYYY-MM-DD in the given timezone (UTC when the zone is unknown). */
export function milestoneDate(occurredAt: string, timeZone: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(occurredAt));
  } catch {
    return occurredAt.slice(0, 10);
  }
}

function Row({ item, timeZone }: { item: MilestoneItem; timeZone: string }) {
  const t = useTranslations("adventureLog");
  const view = milestoneKindView[item.kind];
  const date = milestoneDate(item.occurred_at, timeZone);
  const parts = {
    kind: () => <strong>{t(`kind.${view.key}`)}</strong>,
    date: () => nowrapDate(<time dateTime={item.occurred_at}>{date}</time>),
  };
  return <li className={styles.row} data-milestone-kind={item.kind}>
    <span className={styles.icon}><NavigationIcon name={view.icon} size={32} /></span>
    <p>{item.space_name === null ? t.rich("rowPersonal", parts) : t.rich("row", {
      ...parts,
      chest: () => item.space_id ? <Link href={`/app/spaces/${item.space_id}`}>{item.space_name}</Link> : <span>{item.space_name}</span>,
    })}</p>
  </li>;
}

/** Phase milestones §5.2: the adventure log, newest first, with "load more". */
export function AdventureLog({ initial, timeZone }: { initial: MilestonePage; timeZone: string }) {
  const t = useTranslations("adventureLog");
  const routeState = useTranslations("routeState");
  const online = useOnline();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.next_cursor);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function loadMore() {
    if (!cursor || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const response = await appFetch<{ data: unknown }>(`/api/app/me/milestones?cursor=${encodeURIComponent(cursor)}`, { method: "GET" });
      const page = milestonePageSchema.parse(response.data);
      setItems((current) => [...current, ...page.items.filter((item) => !current.some((row) => row.id === item.id))]);
      setCursor(page.next_cursor);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="adventure-log-title" className={styles.page}>
    <h1 className={styles.title} id="adventure-log-title">{t("title")}</h1>
    {items.length === 0 ? <p className={styles.empty}>{t("empty")}</p>
      : <ol className={styles.list}>{items.map((item) => <Row item={item} key={item.id} timeZone={timeZone} />)}</ol>}
    {failed && <p className={styles.error} role="alert">{routeState("unavailable.message")}</p>}
    {cursor && <PixelButton className={styles.more} disabled={busy || !online} emphasis="secondary" onClick={() => void loadMore()} type="button">
      {t("loadMore")}
    </PixelButton>}
  </section>;
}
