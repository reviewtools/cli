import type { MetricComparison } from "./metrics/comparedMetrics.ts";
import type {
  MetricDetails,
  MetricTool,
  MetricUnit,
} from "./metrics/metricReport.ts";
import type { StoryFailure } from "./report.ts";

/**
 * `failing`: something to fix. `waiting`: someone has to review it. `pending`:
 * still being compared.
 */
export type ReportStatus = "failing" | "passing" | "pending" | "waiting";

interface BaseCommitReport {
  project: string;
  status: ReportStatus;
  /** In a few words, as beside the commit on GitHub. */
  summary: string;
  /** Where a person looks at it. */
  url: string;
}

export type StoryVerdict = "accepted" | "changes-requested";

export interface ReviewerComment {
  storyId: string;
  /** Who wrote it, on GitHub. */
  login: string;
  text: string;
  /** ISO 8601: whether it was written before the last push. */
  created: string;
}

export interface StoryChange {
  storyId: string;
  title: string;
  name: string;
  variantKey: string;
  /** `unstable`: never twice the same image, which proves nothing. */
  status: "added" | "changed" | "removed" | "unstable";
  /** Hex SHA-256 of the images; null for the side that has none. */
  baseHash: string | null;
  headHash: string | null;
  /** Whether an image shows where the two differ. */
  hasDiff: boolean;
  /** Null until someone decides. */
  verdict: StoryVerdict | null;
}

export interface StoriesReport extends BaseCommitReport {
  tool: "visual";
  changes: StoryChange[];
  /** Stories that failed to render or to play. */
  failures: StoryFailure[];
  /** What reviewers said of them, the oldest first. */
  comments: ReviewerComment[];
}

/** A metric that got worse by more than a pull request may without a review. */
export interface MetricChangeToReview {
  /** Of the metric. */
  name: string;
  unit: MetricUnit;
  /** Against the base, below zero for a decrease. */
  change: number;
}

export interface NumbersReview {
  /** Never empty. */
  changes: MetricChangeToReview[];
  /** Of all of them; null until someone decides. */
  verdict: StoryVerdict | null;
}

export interface NumbersReport extends BaseCommitReport, MetricComparison {
  tool: MetricTool;
  /** Null when there is nothing to look at besides the numbers. */
  details: MetricDetails | null;
  /**
   * The first metric as it was, in ISO 8601 `since`. Null unless it got worse
   * little by little, over about a month.
   */
  drift: { since: string; value: number } | null;
  /** Null when no one has to accept anything. */
  review: NumbersReview | null;
}

export type CommitReport = NumbersReport | StoriesReport;

/** The last report of each tool and project of a commit. */
export interface CommitReports {
  commit: string;
  /** Null outside a pull request. */
  pullRequest: number | null;
  /** The worst of its reports. */
  status: ReportStatus;
  /** Empty for a commit nothing was sent for. */
  reports: CommitReport[];
}
