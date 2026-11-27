// Visual feedback follows receipts from the application; it never simulates success.
export const idleActivity = { id: null, kind: 'idle', phase: 'idle', label: 'Ready for your documents', sources: [], revision: 0 };
export function activityReducer(state, event) {
  if (event.type === 'reset') return { ...idleActivity, revision: state.revision + 1 };
  if (event.type === 'begin') return { ...idleActivity, ...event.payload, id: event.id, revision: state.revision + 1 };
  if (event.id !== state.id) return state; // Ignore receipts from an older operation.
  if (['done', 'error'].includes(state.phase)) return state;
  return { ...state, ...event.payload, revision: state.revision + 1 };
}
export async function requestPrivacyMode(fetcher, base, mode) {
  let response;
  try {
    response = await fetcher(`${base}/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new Error('Could not reach the document service to confirm this change. Check that the backend is running, then try again.', { cause: error });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.mode !== mode) throw new Error(data.detail || 'The server did not confirm the requested privacy mode.');
  return data;
}
