/**
 * Supabase's session pooler caps clients (15); while the live site holds some, a build can be turned
 * away ("max clients reached"). Build scripts wait and try again instead of failing the deploy.
 */
export async function withDbRetry<T>(fn: () => Promise<T>, tries = 8): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const msg = String((e as { cause?: unknown })?.cause ?? e);
      if (attempt >= tries || !/max clients|EMAXCONN|too many|timeout|ECONNRESET/i.test(msg)) throw e;
      console.log(`Database busy (${msg.slice(0, 80)}); retrying in ${attempt * 5}s…`);
      await new Promise((r) => setTimeout(r, attempt * 5000));
    }
  }
}
