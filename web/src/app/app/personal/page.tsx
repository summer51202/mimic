import { loadPersonalPage } from '@/features/personal-expenses/personal-queries';
import { PersonalPage } from '@/features/personal-expenses/personal-page';
import { AppReadFailure } from '@/shared/ui/app-read-failure';
import '@/features/personal-expenses/personal.css';
export default async function Page({ searchParams }: { searchParams: Promise<{ space?: string; month?: string; quick?: string; entry?: string; expense?: string }> }) {
  const params = await searchParams;
  let data;
  try { data = await loadPersonalPage(params); }
  catch (error) { return <AppReadFailure error={error} />; }
  return <PersonalPage key={`${data.selected?.id ?? 'empty'}:${data.monthData?.month ?? ''}`} data={data} quick={params.quick === '1'} expense={params.expense}
    entry={params.entry === 'text' ? 'text' : undefined} preferRecentChest={params.quick === '1' && params.entry === 'text' && !params.space} />;
}
