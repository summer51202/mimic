import { AdventureLog } from '@/features/milestones/adventure-log';
import { loadLogTimezone, loadMilestonePage } from '@/features/milestones/milestone-queries';
import { AppReadFailure } from '@/shared/ui/app-read-failure';

/** Phase milestones §5.2. Part of the Home section: navigation keeps Home current. */
export default async function AdventureLogPage() {
  let page, timeZone;
  try { [page, timeZone] = await Promise.all([loadMilestonePage(), loadLogTimezone()]); }
  catch (error) { return <AppReadFailure error={error} />; }
  return <AdventureLog initial={page} timeZone={timeZone} />;
}
