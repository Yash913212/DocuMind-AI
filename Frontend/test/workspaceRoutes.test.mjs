import assert from 'node:assert/strict';
import test from 'node:test';
import { WORKSPACE_ROUTES, getWorkspaceRoute, workspaceRouteFromPath, navigateWorkspace, WORKSPACE_NAVIGATION_EVENT } from '../src/utils/workspaceRoutes.js';

test('canonical workspace paths are distinct and resolve to the intended tool', () => {
  assert.equal(new Set(WORKSPACE_ROUTES.map(route => route.path)).size, 7);
  for (const route of WORKSPACE_ROUTES) {
    assert.match(route.path, /^\/workspace\/[a-z-]+$/);
    assert.equal(workspaceRouteFromPath(route.path)?.id, route.id);
  }
});
test('legacy view names resolve to canonical paths without accepting arbitrary paths', () => {
  assert.equal(getWorkspaceRoute('home')?.path, '/workspace/overview');
  assert.equal(getWorkspaceRoute('MAP')?.path, '/workspace/knowledge-map');
  assert.equal(getWorkspaceRoute('study')?.path, '/workspace/question-generator');
  for (const value of ['__proto__', '../chat', 'https://example.com', 'unknown', null]) assert.equal(getWorkspaceRoute(value), undefined);
  assert.equal(workspaceRouteFromPath('/workspace/unknown'), undefined);
});
test('document helpers use the mounted router, with a working outside-workspace fallback', () => {
  const previous = globalThis.window;
  const assigned = [], handled = [];
  globalThis.window = Object.assign(new EventTarget(), { location: { assign: path => assigned.push(path) } });
  try {
    const handler = event => { event.preventDefault(); handled.push(event.detail); };
    window.addEventListener(WORKSPACE_NAVIGATION_EVENT, handler);
    assert.equal(navigateWorkspace('library'), true);
    assert.deepEqual(handled, ['library']);
    assert.deepEqual(assigned, []);
    window.removeEventListener(WORKSPACE_NAVIGATION_EVENT, handler);
    navigateWorkspace('chat');
    assert.deepEqual(assigned, ['/workspace/chat']);
    assert.equal(navigateWorkspace('unknown'), false);
    assert.equal(assigned.length, 1);
  } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
});
