import { redirect } from 'next/navigation';
import { AnalysisPage } from '@/features/analysis/analysis-page';
import { readAnalysisParams } from '@/features/analysis/analysis-params';
import { loadAnalysis } from '@/features/analysis/analysis-queries';
import { ApiError } from '@/shared/api/errors';
import { AppReadFailure } from '@/shared/ui/app-read-failure';
import '@/features/analysis/analysis.css';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = readAnalysisParams(raw);
  let loaded;
  try { loaded = await loadAnalysis(params); }
  catch (error) {
    // An address with a future day, or a currency or category this reader does not have: start over from this month.
    if (error instanceof ApiError && Object.keys(raw).length && (error.status === 400 || (error.status === 404 && params.category))) redirect('/app/analysis');
    return <AppReadFailure error={error} />;
  }
  return <AnalysisPage {...loaded} params={params} />;
}
