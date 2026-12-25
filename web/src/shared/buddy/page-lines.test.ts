import { createTranslator } from "next-intl";
import { expect, it } from "vitest";

import en from "@/i18n/messages/en.json";
import ja from "@/i18n/messages/ja.json";
import zh from "@/i18n/messages/zh-TW.json";

import { analysisLines, homeLines, personalLines, sharedLines, shorten, taskLines } from "./page-lines";

const say = createTranslator({ locale: "zh-TW", messages: zh, namespace: "buddy.say" }) as never;
const english = createTranslator({ locale: "en", messages: en, namespace: "buddy.say" }) as never;
const japanese = createTranslator({ locale: "ja", messages: ja, namespace: "buddy.say" }) as never;

const today = "2026-12-25";
const activity = (title: string, occurred_on = today) => ({ id: title, title, occurred_on, amount_minor: "12000" });
const chest = (...recent_activity: ReturnType<typeof activity>[]) => ({ access: "PARTICIPANT", recent_activity }) as never;
const home = (cards: never[], task_count = 0, latest: ReturnType<typeof activity> | null = null, t = say) =>
  homeLines(t, { data: { cards, task_count }, today, latest: latest && { activity: latest, currency: "TWD" }, money: (minor) => `$${Number(minor) / 100}` });

it("tells on home: quests, today's records, the last record", () => {
  const lunch = activity("午餐");
  expect(home([chest(lunch, activity("捷運", "2026-12-24")), chest(activity("咖啡")), { access: "GOVERNANCE" } as never], 2, lunch))
    .toEqual(["有 2 件任務在等你", "今天記了 2 筆", "上一筆是「午餐」$120"]);
  expect(home([chest(activity("捷運", "2026-12-24"))], 0, activity("捷運"))).toEqual(["上一筆是「捷運」$120"]);
  expect(home([])).toEqual([]);
  expect(home([chest(lunch)], 1, lunch, english)).toEqual(["1 quest is waiting for you", "1 logged today", "Last one: “午餐” $120"]);
});

it("does not count today when home may have left some of today's records out", () => {
  expect(home([chest(activity("a"), activity("b"), activity("c"))])).toEqual([]);
  expect(home([chest(activity("a"), activity("b"), activity("c", "2026-12-24"))])).toEqual(["今天記了 2 筆"]);
});

const month = (over = {}) => ({
  month: "2026-12", next_cursor: null, items: [{ title: "拉麵", occurred_on: "2026-12-24" }, { title: "捷運", occurred_on: "2026-12-02" }],
  categories: [{ category_id: "a", category_name: "交通", spending_minor: "900" }, { category_id: "b", category_name: "Food", spending_minor: "28000" }], ...over,
}) as never;
const personal = (data: never, t = say, now: string | undefined = "2026-12-28") => personalLines(t, {
  today: now, month: data, currentMonth: "2026-12", categoryName: (id, fallback) => (id === "b" ? "飲食" : fallback), day: (date) => date.slice(5),
});

it("tells in a personal chest: count, largest category, last record", () => {
  expect(personal(month())).toEqual(["這個月記了 2 筆", "這個月飲食最多", "上一筆是 12-24 的「拉麵」"]);
  expect(personal(month({ next_cursor: "more" }))).toEqual(["這個月飲食最多", "上一筆是 12-24 的「拉麵」"]);
  expect(personal(month({ categories: [] }))).toEqual(["這個月記了 2 筆", "上一筆是 12-24 的「拉麵」"]);
  expect(personal(month(), japanese)).toEqual(["今月は 2 件記録しました", "今月いちばん多いのは飲食です", "最後の記録は 12-24 の「拉麵」"]);
});

it("has sentences of their own for today and yesterday, without spaces", () => {
  const last = (t: typeof say, now?: string) => personalLines(t, { today: now, month: month(), currentMonth: "2026-12", categoryName: () => "x", day: (date) => date.slice(5) }).at(-1);
  expect([say, english, japanese].map((t) => last(t, "2026-12-24"))).toEqual(["上一筆是今天的「拉麵」", "Last one: “拉麵” today", "最後の記録は今日の「拉麵」"]);
  expect([say, english, japanese].map((t) => last(t, "2026-12-25"))).toEqual(["上一筆是昨天的「拉麵」", "Last one: “拉麵” yesterday", "最後の記録は昨日の「拉麵」"]);
  // Two days ago, tomorrow (a chest in another timezone), and before the browser clock is known.
  for (const now of ["2026-12-26", "2026-12-23", undefined]) expect(last(say, now)).toBe("上一筆是 12-24 的「拉麵」");
});

it("has nothing to tell about an empty month, another month or no chest", () => {
  expect(personal(month({ items: [], categories: [] }))).toEqual([]);
  expect(personal(month({ month: "2026-11" }))).toEqual([]);
  expect(personal(null as never)).toEqual([]);
});

const spent = (...days: string[]) => days.map((occurred_on) => ({ occurred_on }));
const batch = (status: string, ...transfers: string[]) => ({ status, transfers: transfers.map((item) => ({ status: item })) }) as never;

it("tells in a shared chest: this month's count, transfers that somebody still has to confirm", () => {
  const shared = (expenses: { occurred_on: string }[], more: boolean, ...batches: never[]) => sharedLines(say, { expenses, more, batches, currentMonth: "2026-12" });
  expect(shared(spent("2026-12-25", "2026-12-01", "2026-11-30"), false, batch("PENDING", "AWAITING_PAYMENT", "SENT", "COMPLETED"), batch("COMPLETED", "COMPLETED")))
    .toEqual(["這個月一起記了 2 筆", "還有 2 筆轉帳等確認"]);
  // Older ones are not loaded: only certain when the list reaches into the month before.
  expect(shared(spent("2026-12-25", "2026-11-30"), true)).toEqual(["這個月一起記了 1 筆"]);
  expect(shared(spent("2026-12-25", "2026-12-01"), true)).toEqual([]);
  expect(shared([], false)).toEqual([]);
});

it("tells on the analysis page: largest category, days with records up to today", () => {
  const data = {
    range: { start: "2026-12-21", end: "2026-12-27", days_elapsed: 5, current: true, today },
    days: [["2026-12-21", 1], ["2026-12-22", 0], ["2026-12-25", 3], ["2026-12-27", 1]].map(([date, count]) => ({ date, count })),
  } as never;
  expect(analysisLines(say, { top: "飲食", data })).toEqual(["這期飲食最多", "5 天裡有 2 天有記帳"]);
  expect(analysisLines(english, { top: null, data })).toEqual(["Something logged on 2 of 5 days"]);
  expect(analysisLines(say, { top: null, data: { ...(data as object), days: [] } as never })).toEqual([]);
});

it("tells on the quest page how many are left, or that all are done", () => {
  expect(taskLines(say, 3)).toEqual(["還有 3 件任務"]);
  expect(taskLines(say, 0)).toEqual(["任務都清完了"]);
  expect(taskLines(english, 1)).toEqual(["1 quest left"]);
});

it("cuts long names, wide characters counting double", () => {
  expect(shorten("Sixteen letters!")).toBe("Sixteen letters!");
  expect(shorten("Groceries for the week")).toBe("Groceries for th…");
  expect(shorten("和朋友一起吃晚")).toBe("和朋友一起吃晚");
  expect(shorten("和朋友一起吃晚餐續攤")).toBe("和朋友一起吃晚餐…");
});
