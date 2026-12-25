import type { useTranslations } from "next-intl";

import type { Analysis } from "@/shared/api/analysis-contracts";
import type { HomeCard, HomeResponse } from "@/shared/api/home-contracts";
import type { PersonalMonth } from "@/shared/api/personal-expense-contracts";
import type { SharedBatch, SharedExpense } from "@/shared/api/shared-finance-contracts";
import { daysFrom } from "@/shared/i18n/format-date";

type Say = ReturnType<typeof useTranslations<"buddy.say">>;
type Activity = Extract<HomeCard, { access: "PARTICIPANT" }>["recent_activity"][number];

/** `/home` sends this many of the newest records of a chest. */
const recentLimit = 3;
/** In Latin letters; a Chinese or Japanese character counts as two. Keeps every sentence within two lines. */
const nameWidth = 16;
const wide = /[\u1100-\u11ff\u2e80-\ud7ff\uf900-\ufaff\uff00-\uff60\u{1f000}-\u{3ffff}]/u;

export function shorten(name: string): string {
  let width = 0;
  let short = "";
  for (const character of name) {
    width += wide.test(character) ? 2 : 1;
    if (width > nameWidth) return `${short.trimEnd()}…`;
    short += character;
  }
  return name;
}

const lines = (...said: (string | false | null | undefined | 0)[]) => said.filter((line): line is string => !!line);
const monthOf = (date: string) => date.slice(0, 7);

/** Null when the answer may hold only a part of today's records. */
function countToday(cards: HomeCard[], today: string): number | null {
  let count = 0;
  for (const card of cards) {
    if (card.access !== "PARTICIPANT") continue;
    const { recent_activity: recent } = card;
    if (recent.length >= recentLimit && recent.every((activity) => activity.occurred_on >= today)) return null;
    count += recent.filter((activity) => activity.occurred_on === today).length;
  }
  return count;
}

export function homeLines(say: Say, { data, latest, today, money }: {
  data: Pick<HomeResponse, "cards" | "task_count">; latest: { activity: Activity; currency: string } | null;
  today: string | undefined; money: (minor: string, currency: string) => string;
}) {
  const count = today ? countToday(data.cards, today) : null;
  return lines(
    data.task_count > 0 && say("home.tasks", { count: data.task_count }),
    count && say("home.today", { count }),
    latest && say("home.last", { title: shorten(latest.activity.title), amount: money(latest.activity.amount_minor, latest.currency) }),
  );
}

/** Only for the running month: the sentences are about "this month". */
export function personalLines(say: Say, { month, currentMonth, today, categoryName, day }: {
  month: Pick<PersonalMonth, "month" | "items" | "categories" | "next_cursor"> | null; currentMonth: string; today: string | undefined;
  categoryName: (id: string, fallback: string) => string;
  /** Month and day, never "today" or the like: those have sentences of their own, without the spaces around a date. */
  day: (date: string) => string;
}) {
  if (!month || month.month !== currentMonth || !month.items.length) return [];
  const [last] = month.items;
  const title = shorten(last.title);
  const ago = today ? daysFrom(today, last.occurred_on) : null;
  const top = month.categories.reduce<PersonalMonth["categories"][number] | null>((best, category) =>
    BigInt(category.spending_minor) > BigInt(best?.spending_minor ?? 0) ? category : best, null);
  return lines(
    !month.next_cursor && say("personal.count", { count: month.items.length }),
    top && say("personal.top", { category: shorten(categoryName(top.category_id, top.category_name)) }),
    ago === 0 ? say("personal.lastToday", { title }) : ago === -1 ? say("personal.lastYesterday", { title })
      : say("personal.last", { date: day(last.occurred_on), title }),
  );
}

export function sharedLines(say: Say, { expenses, more, batches, currentMonth }: {
  /** Newest first; `more`: there are older ones that the page has not loaded. */
  expenses: Pick<SharedExpense, "occurred_on">[]; more: boolean;
  batches: Pick<SharedBatch, "status" | "transfers">[]; currentMonth: string;
}) {
  const oldest = expenses.at(-1);
  const whole = !more || (oldest !== undefined && monthOf(oldest.occurred_on) < currentMonth);
  const count = whole ? expenses.filter(({ occurred_on }) => monthOf(occurred_on) === currentMonth).length : 0;
  const pending = batches.filter(({ status }) => status === "PENDING")
    .flatMap(({ transfers }) => transfers).filter(({ status }) => status !== "COMPLETED").length;
  return lines(
    count > 0 && say("shared.count", { count }),
    pending > 0 && say("shared.pending", { count: pending }),
  );
}

export function analysisLines(say: Say, { top, data }: { top: string | null; data: Pick<Analysis, "days" | "range"> }) {
  // The days to come are in the answer too; a year has none in it.
  const { start, today, days_elapsed: elapsed } = data.range;
  const days = data.days.filter(({ date, count }) => count > 0 && date >= start && date <= today).length;
  return lines(
    top && say("analysis.top", { category: shorten(top) }),
    days > 0 && say("analysis.days", { elapsed, days }),
  );
}

export function taskLines(say: Say, count: number) {
  return [count > 0 ? say("tasks.left", { count }) : say("tasks.none")];
}
