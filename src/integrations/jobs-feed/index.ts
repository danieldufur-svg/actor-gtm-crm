import { liveJobsFeed } from "./live";
import { mockJobsFeed } from "./mock";
import type { JobsFeedAdapter } from "./types";

/** JOBS_FEED_MODE=live with JOBS_API_URL + JOBS_API_KEY uses the licensed API; anything else replays the mock. */
export function jobsFeed(): JobsFeedAdapter {
  const { JOBS_FEED_MODE, JOBS_API_URL, JOBS_API_KEY } = process.env;
  return JOBS_FEED_MODE === "live" && JOBS_API_URL && JOBS_API_KEY ? liveJobsFeed(JOBS_API_URL, JOBS_API_KEY) : mockJobsFeed;
}
