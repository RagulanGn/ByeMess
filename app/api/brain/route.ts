import { buildIndex } from '@/lib/brain';

export async function GET() {
  const index = await buildIndex();
  return Response.json({ ok: true, ...index });
}
