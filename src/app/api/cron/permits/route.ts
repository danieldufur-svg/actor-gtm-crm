import { getDb } from "@/db";
import { syncPermits } from "@/integrations/permits/sync";

/**
 * Daily permit sync. Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`
 * (schedule in vercel.json). Without the secret configured, the route refuses to run.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const stats = await syncPermits(await getDb());
    return Response.json({ ok: true, stats });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
}
