import { getDb } from "@/db";
import { runAutomations } from "@/integrations/automations/run";

/**
 * Daily automations run: writes due emails into the Outbox (never sends). Vercel Cron calls this with
 * `Authorization: Bearer $CRON_SECRET` (schedule in vercel.json). Without the secret, it refuses to run.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    return Response.json({ ok: true, stats: await runAutomations(await getDb()) });
  } catch (e) {
    return Response.json({ ok: false, error: (e as Error).message }, { status: 502 });
  }
}
