import { API_BASE } from '../../config';

export const dynamic = 'force-static';

export function GET() {
  return Response.json({ apiBase: API_BASE });
}
