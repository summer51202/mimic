import { loadSharedWorkspace } from '@/features/shared-expenses/shared-queries';
import { SharedWorkspace } from '@/features/shared-expenses/shared-workspace';
import { loadPooledWorkspace } from '@/features/pooled-funds/pooled-queries';
import { PooledWorkspace } from '@/features/pooled-funds/pooled-workspace';
import { authenticatedServerApi } from '@/shared/api/authenticated-server-api';
import { financialSpaceSchema } from '@/shared/api/financial-space-contracts';
import { AppReadFailure } from '@/shared/ui/app-read-failure';
import '@/features/shared-expenses/shared.css';
import '@/features/pooled-funds/pooled.css';

export default async function Page({ params, searchParams = Promise.resolve({}) }: { params: Promise<{ spaceId: string }>; searchParams?: Promise<{ quick?: string; task?: string }> }) {
  const { spaceId } = await params;
  const query = await searchParams;
  const quick = query.quick === '1';
  // U3: `?task=KIND:<entityId>` from a task card; the workspace scrolls to that row and drops the parameter.
  const task = typeof query.task === 'string' ? query.task : undefined;
  const target = /^([A-Z_]+):([0-9a-f-]{36})$/i.exec(task ?? '');
  let workspace:
    | { mode: 'POOLED_FUND'; initial: Awaited<ReturnType<typeof loadPooledWorkspace>> }
    | { mode: 'SHARED_EXPENSES'; initial: Awaited<ReturnType<typeof loadSharedWorkspace>> };

  try {
    const space = financialSpaceSchema.parse(await authenticatedServerApi(`/spaces/${spaceId}`, { method: 'GET' }));
    if (space.access !== 'PARTICIPANT') throw new Error('SPACE_NOT_FOUND');
    if (space.mode === 'POOLED_FUND') workspace = { mode: space.mode, initial: await loadPooledWorkspace(spaceId) };
    else if (space.mode === 'SHARED_EXPENSES') workspace = { mode: space.mode, initial: await loadSharedWorkspace(spaceId, target?.[1] === 'SHARED_EXPENSE' ? target[2] : undefined) };
    else throw new Error('SPACE_NOT_FOUND');
  }
  catch (error) { return <AppReadFailure error={error} />; }

  if (workspace.mode === 'POOLED_FUND') return <PooledWorkspace initial={workspace.initial} quick={quick} task={task} />;
  return <SharedWorkspace initial={workspace.initial} quick={quick} task={task} />;
}
