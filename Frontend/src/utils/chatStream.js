import { readEventStream } from './readEventStream.js';

export class PrivacyRefusal extends Error {
  constructor() {
    super('Personal records and credentials belong in Private mode. Start a private conversation and enter the question there. Nothing was transferred.');
  }
}

// Only a successful end event is a commit point. Never expose a blocked
// question to a history writer, activity preview or follow-up request.
export async function* chatStream(response) {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (error.code === 'private_mode_required') throw new PrivacyRefusal();
    throw new Error(typeof error.detail === 'string' ? error.detail : 'Chat request failed');
  }
  for await (const data of readEventStream(response.body)) {
    if (data.query_type === 'privacy' || data.code === 'private_mode_required') throw new PrivacyRefusal();
    if (data.type === 'error' || (data.type === 'end' && data.status === 'error')) {
      throw new Error(data.error || data.message || 'The model could not complete the answer.');
    }
    yield data;
    if (data.type === 'end') return;
  }
  throw new Error('The answer stream ended before completion. You can retry your question.');
}

export function cleanLegacySession(session) {
  if (session.privacyMode === 'private' || !Array.isArray(session.messages)) return session;
  const messages = [];
  for (const message of session.messages) {
    if (message.role === 'assistant' && message.content?.startsWith("I can't process or provide personal financial details, home records, or credentials in Normal mode.")) {
      if (messages.at(-1)?.role === 'user') messages.pop();
    } else messages.push(message);
  }
  return messages.length === session.messages.length ? session : { ...session, messages, title: 'Filtered conversation' };
}
