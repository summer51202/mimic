import { loadImportPage } from '@/features/personal-import/import-queries';
import { PersonalImportPage } from '@/features/personal-import/personal-import-page';
import { AppReadFailure } from '@/shared/ui/app-read-failure';
import '@/features/personal-import/personal-import.css';

export default async function Page({ searchParams }: { searchParams: Promise<{ space?: string; mode?: string }> }) {
  const params = await searchParams;
  let data;
  try { data = await loadImportPage(params); }
  catch (error) { return <AppReadFailure error={error} />; }
  return <PersonalImportPage key={data.space.id} data={data} />;
}
