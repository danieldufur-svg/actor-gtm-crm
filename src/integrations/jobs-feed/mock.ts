import type { FeedPosting, JobsFeedAdapter } from "./types";

const day = (now: Date, ago: number) => new Date(now.getTime() - ago * 86400000).toISOString().slice(0, 10);

/**
 * Made-up postings shaped like a licensed jobs API response. Every company is named "Sample …".
 * Two rows are there to show the filter working: one outside the Bay Area, one forklift job.
 */
export function mockPostings(now: Date): FeedPosting[] {
  return [
    { externalId: "mock-101", company: "Sample Diablo Grading & Paving", title: "Excavator Operator (Union, Local 3)", city: "Concord", url: null, postedOn: day(now, 1), snippet: "Mass grading on a 40-acre subdivision. 6 a.m. starts, 10-hour days." },
    { externalId: "mock-102", company: "Sample Peninsula Underground", title: "Heavy Equipment Operator - Utilities", city: "Redwood City", url: null, postedOn: day(now, 2), snippet: "Trenching for water and sewer mains. Excavator and backhoe experience required." },
    { externalId: "mock-103", company: "Sample Silicon Valley Earthworks", title: "Wheel Loader Operator - Aggregate Yard", city: "San Jose", url: null, postedOn: day(now, 3), snippet: "Loading trucks all shift at our aggregate yard. Two openings." },
    { externalId: "mock-104", company: "Sample East Bay Demolition", title: "Equipment Operator (Excavator / Skid Steer)", city: "Richmond", url: null, postedOn: day(now, 5), snippet: "Demo and haul-off. Overtime available." },
    { externalId: "mock-105", company: "Sample Marin Site Development", title: "Backhoe / Loader Operator", city: "San Rafael", url: null, postedOn: day(now, 6), snippet: "Residential site prep, steady through spring." },
    { externalId: "mock-106", company: "Sample Tri-Valley Trenching", title: "Mini Excavator Operator", city: "Pleasanton", url: null, postedOn: day(now, 8), snippet: "Utility trenching crew. Already rents from us." },
    { externalId: "mock-107", company: "Sample Sacramento Aggregates", title: "Loader Operator", city: "Sacramento", url: null, postedOn: day(now, 2), snippet: "Outside the Bay Area: the sync skips it." },
    { externalId: "mock-108", company: "Sample Hayward Distribution Center", title: "Forklift Operator - Swing Shift", city: "Hayward", url: null, postedOn: day(now, 1), snippet: "Forklift job: not an equipment-operator posting, so this feed skips it." },
  ];
}

export const mockJobsFeed: JobsFeedAdapter = {
  mode: "mock",
  fetchPostings: async (now) => mockPostings(now),
};
