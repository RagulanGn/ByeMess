import { ask } from '@/lib/brain';

export async function POST(req: Request) {
  let body: { question?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: 'JSON invalide' }, { status: 400 });
  }

  const { question } = body;
  if (typeof question !== 'string' || question.trim().length === 0) {
    return Response.json({ ok: false, error: 'question requise' }, { status: 400 });
  }

  const result = await ask(question);
  return Response.json({ ok: true, ...result });
}
