import { submit } from "@/lib/inquiry/server";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  let input: unknown;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return new Response(null, { status: 400 }); }
  try { return new Response(null, { status: await submit((await params).slug, input) }); }
  catch { return new Response(null, { status: 503 }); }
}
