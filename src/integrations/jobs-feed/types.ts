/** One posting as a jobs API returns it. Company and job details only: no applicant data. */
export type FeedPosting = {
  externalId: string;
  company: string;
  title: string;
  city: string | null;
  url: string | null;
  postedOn: string | null; // YYYY-MM-DD
  snippet: string | null;
};

export interface JobsFeedAdapter {
  mode: "mock" | "live";
  /** Bay Area heavy-equipment operator postings, newest first. */
  fetchPostings(now: Date): Promise<FeedPosting[]>;
}
