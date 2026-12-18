import { expect, it } from "vitest";
import { runtimeUrl } from "./client";

it.skip("moves Supabase session pooler URLs to the transaction pooler", () => {
  expect(runtimeUrl("postgresql://u:p@aws-0-us-west-1.pooler.supabase.com:5432/postgres")).toBe("postgresql://u:p@aws-0-us-west-1.pooler.supabase.com:6543/postgres");
  expect(runtimeUrl("postgresql://u:p@aws-0-us-west-1.pooler.supabase.com:6543/postgres")).toBe("postgresql://u:p@aws-0-us-west-1.pooler.supabase.com:6543/postgres");
  expect(runtimeUrl("postgresql://u:p@db.abc.supabase.co:5432/postgres")).toBe("postgresql://u:p@db.abc.supabase.co:5432/postgres");
});
