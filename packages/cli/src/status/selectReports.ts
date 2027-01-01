import type {
  CommitReports,
  MetricTool,
  ReportStatus,
} from "@reviewtools/shared";

export type ReportTool = MetricTool | "visual";

/** What to read of a commit: everything when nothing is said. */
export interface ReportSelection {
  tool: ReportTool | undefined;
  project: string | undefined;
  /** Ids of stories, as the reports give them. */
  stories: readonly string[];
}

/** As the server sums a commit up. */
const worstFirst: readonly ReportStatus[] = [
  "failing",
  "pending",
  "waiting",
  "passing",
];

/**
 * The reports that were asked for, with the status of these alone. A story asked
 * for keeps its report whole, but for the other stories: its status is still that
 * of the report. Nothing yet is pending, as for a whole commit.
 */
export const selectReports = (
  commitReports: CommitReports,
  { tool, project, stories }: ReportSelection,
): CommitReports => {
  if (tool === undefined && project === undefined && stories.length === 0) {
    return commitReports;
  }
  const isWanted = ({ storyId }: { storyId: string }): boolean =>
    stories.length === 0 || stories.includes(storyId);
  const reports = commitReports.reports
    .filter(
      (report) =>
        (tool === undefined || report.tool === tool) &&
        (project === undefined || report.project === project) &&
        (stories.length === 0 || report.tool === "visual"),
    )
    .map((report) =>
      report.tool === "visual"
        ? {
            ...report,
            changes: report.changes.filter(isWanted),
            failures: report.failures.filter(isWanted),
            comments: report.comments.filter(isWanted),
          }
        : report,
    );
  return {
    ...commitReports,
    reports,
    status:
      worstFirst.find((status) =>
        reports.some((report) => report.status === status),
      ) ?? "pending",
  };
};
