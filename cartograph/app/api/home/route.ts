import os from "node:os";

// The home directory is machine-specific, so this must never be prerendered.
export const dynamic = "force-dynamic";

export async function GET() {
  const home = process.env.HOME || os.homedir();
  return Response.json({ home });
}
