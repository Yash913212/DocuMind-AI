/** Canonical page names shared by the router, navigation and legacy links. */
export const WORKSPACE_ROUTES = [
  { id: 'home', slug: 'overview', label: 'Overview', aliases: ['home'] },
  { id: 'chat', slug: 'chat', label: 'Chat & reasoning', aliases: [] },
  { id: 'library', slug: 'documents', label: 'Document library', aliases: ['library', 'document-library'] },
  { id: 'compare', slug: 'revision-comparison', label: 'Revision comparison', aliases: ['compare'] },
  { id: 'map', slug: 'knowledge-map', label: 'Knowledge map', aliases: ['map'] },
  { id: 'study', slug: 'question-generator', label: 'Generate questions', aliases: ['study', 'questions'] },
  { id: 'architecture', slug: 'architecture', label: 'Architecture', aliases: [] },
].map(route => ({ ...route, path: `/workspace/${route.slug}` }));

export function getWorkspaceRoute(value) {
  if (typeof value !== 'string') return undefined;
  const name = value.toLowerCase();
  return WORKSPACE_ROUTES.find(route => route.id === name || route.slug === name || route.aliases.includes(name));
}

export function workspaceRouteFromPath(pathname) {
  return WORKSPACE_ROUTES.find(route => route.path === pathname);
}

export function workspaceHref(viewId) {
  return getWorkspaceRoute(viewId)?.path || '/workspace/overview';
}

export const WORKSPACE_NAVIGATION_EVENT = 'documind:workspace-navigation';

/** Allows document/session helpers to navigate through the mounted Next router. */
export function navigateWorkspace(viewId) {
  const route = getWorkspaceRoute(viewId);
  if (!route || typeof window === 'undefined') return false;
  const event = new CustomEvent(WORKSPACE_NAVIGATION_EVENT, { detail: route.id, cancelable: true });
  // The workspace handles this without resetting its shared providers. Outside
  // the workspace, a normal navigation still opens the requested destination.
  if (window.dispatchEvent(event)) window.location.assign(route.path);
  return true;
}
