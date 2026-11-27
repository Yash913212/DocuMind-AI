import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { WORKSPACE_ROUTES, getWorkspaceRoute } from '../../../utils/workspaceRoutes';
type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return WORKSPACE_ROUTES.map(route => ({ section: route.slug }));
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  const route = getWorkspaceRoute(section);
  if (!route) notFound();
  return { title: `${route.label} | DocuMind AI`, alternates: { canonical: route.path } };
}
export default async function WorkspacePage({ params }: Props) {
  const { section } = await params;
  const route = getWorkspaceRoute(section);
  if (!route) notFound();
  if (section !== route.slug) redirect(route.path);
  // The persistent layout renders the active tool; this page validates its URL.
  return null;
}
