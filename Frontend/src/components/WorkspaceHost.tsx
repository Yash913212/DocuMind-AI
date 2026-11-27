'use client';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { getWorkspaceRoute, workspaceRouteFromPath, workspaceHref } from '../utils/workspaceRoutes';

function OpeningWorkspace() {
  return <div className="workspace-loading" role="status"><div className="skeleton" /><p>Opening your workspace…</p></div>;
}
const Workspace = dynamic(() => import('../App'), { ssr: false, loading: OpeningWorkspace });

// Keeping the app in the shared layout preserves UI/privacy providers as the
// server-owned page route and metadata change.
export default function WorkspaceHost({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (pathname !== '/workspace') return;
    // Fragments never reach the server; migrate old bookmarks in the browser.
    const legacy = getWorkspaceRoute(window.location.hash.slice(1));
    router.replace((legacy?.path || workspaceHref('home')) + window.location.search);
  }, [pathname, router]);
  if (pathname === '/workspace') return <OpeningWorkspace />;
  if (!workspaceRouteFromPath(pathname)) return children;
  return <><Workspace />{children}</>;
}
