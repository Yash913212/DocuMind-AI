import { notFound, redirect } from 'next/navigation';
import { getWorkspaceRoute } from '../../utils/workspaceRoutes';
export default async function LegacyRoute({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  if (view === 'home') redirect('/');
  const route = getWorkspaceRoute(view);
  if (route) redirect(route.path);
  notFound();
}
