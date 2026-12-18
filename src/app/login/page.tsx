import { Suspense } from "react";
import { safeNext } from "@/lib/session";

export const metadata = { title: "Sign in · Actor GTM CRM" };

type SearchParams = Promise<{ next?: string; error?: string }>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen grid place-items-center bg-ground px-4">
      <Suspense fallback={null}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginForm({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
      <form method="post" action="/api/login" className="w-full max-w-sm bg-white border border-line rounded-xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-md bg-amber" aria-hidden />
          <span className="font-display font-semibold tracking-[.14em]">ACTOR GTM</span>
        </div>
        <h1 className="font-display text-2xl font-semibold">Sign in</h1>
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1.5 text-sm text-muted">
          Password
          <input
            type="password"
            name="password"
            required
            autoFocus
            autoComplete="current-password"
            className="h-11 rounded-md border border-line px-3 text-base text-ink"
          />
        </label>
        {sp.error && <p className="text-sm text-quiet" role="alert">That password didn&apos;t match. Try again.</p>}
        <button type="submit" className="h-11 rounded-md bg-ink text-white font-semibold">Sign in</button>
        <p className="text-xs text-muted">You stay signed in on this device for 30 days.</p>
      </form>
  );
}
