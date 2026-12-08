import { cookies } from "next/headers";

import { listGroups } from "@/features/groups/group-queries";
import { loadHome, loadHomeAvatar } from "@/features/home/home-queries";
import { HomePage } from "@/features/home/home-page";
import { loadQuickExpenseSections } from "@/features/quick-expense/quick-expense-sections";
import { homeContextCookie, resolveHomeGroup } from "@/features/home/home-context";
import { AppReadFailure } from "@/shared/ui/app-read-failure";
import '@/features/home/home.css';

interface AppPageProps {
  searchParams?: Promise<{ group?: string | string[]; quick?: string | string[] }>;
}

const groupPreferenceCookie = "mimic_group";

export default async function AppPage({ searchParams }: AppPageProps) {
  const emptyParams: { group?: string | string[]; quick?: string | string[] } = {};
  const [params, cookieStore] = await Promise.all([
    searchParams ?? Promise.resolve(emptyParams),
    cookies(),
  ]);
  let groups;

  try {
    groups = await listGroups();
  } catch (error) {
    return <AppReadFailure error={error} />;
  }
  const urlGroup = Array.isArray(params.group) ? params.group[0] : params.group;
  const quick = (Array.isArray(params.quick) ? params.quick[0] : params.quick) === '1';
  const selectedGroupId = resolveHomeGroup({
    urlGroup, quick, groups,
    quickGroup: cookieStore.get(groupPreferenceCookie)?.value,
    homeContext: cookieStore.get(homeContextCookie)?.value,
  });
  let home, avatar;
  try { [home, avatar] = await Promise.all([loadHome(selectedGroupId ?? undefined), loadHomeAvatar()]); }
  catch (error) { return <AppReadFailure error={error} />; }
  // UX3: quick expense lists every chest, so the other contexts are read too (failures are left out).
  const quickSections = await loadQuickExpenseSections({ groups, selectedGroupId, home, load: loadHome });
  return <HomePage avatar={avatar} data={home} groups={groups} openQuick={quick} quickSections={quickSections} />;
}
