/** npm run sync:permits  (PERMITS_MODE=mock replays recorded real permits offline) */
import { createDb } from "../src/db/client";
import { syncPermits } from "../src/integrations/permits/sync";

const db = await createDb();
const stats = await syncPermits(db);
console.log(stats);
process.exit(0);
