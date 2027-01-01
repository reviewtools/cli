import type {
  CommitReport,
  CommitReports,
  DependencyChanges,
  MetricDetails,
  NumbersReport,
  StoriesReport,
  StoryChange,
} from "@reviewtools/shared";
import { formatMetricChange, formatMetricValue } from "@reviewtools/shared";
import { describeMetric } from "../report/describeMetricReport.ts";
import { limitLines } from "../report/limitLines.ts";
import { describeFailures } from "../visual/describeFailures.ts";

/**
 * Names and comments are written by others: on one line, and without what a
 * terminal would obey or show in another order.
 */
const toLine = (text: string): string =>
  text
    .replaceAll(/[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]+/gu, " ")
    .trim();

/** What someone chose to add, and what is wrong with the rest. */
const describeDependencies = ({
  added,
  duplicated,
  vulnerabilities,
}: DependencyChanges): string[] => [
  ...vulnerabilities.map(
    ({ name, version, severity, title }) =>
      `vulnerable: ${name} ${version} (${severity}): ${title}`,
  ),
  ...added
    .filter(({ isDirect }) => isDirect)
    .map(({ name, version, isDev, bytes, license }) => {
      const facts = [
        ...(isDev ? ["dev"] : []),
        ...(bytes === undefined ? [] : [formatMetricValue(bytes, "bytes")]),
        ...(license === undefined ? [] : [license]),
      ];
      return `added: ${name} ${version}${facts.length > 0 ? ` (${facts.join(", ")})` : ""}`;
    }),
  ...duplicated.map(
    ({ name, versions }) =>
      `in several versions: ${name} ${versions.join(", ")}`,
  ),
];

const describeDetails = (details: MetricDetails | null): string[] => {
  switch (details?.kind) {
    case "failed-tests": {
      return details.tests.map(
        ({ name, message }) =>
          `failed: ${name}${message === undefined ? "" : `: ${message}`}`,
      );
    }
    case "uncovered-lines": {
      return details.files.flatMap(({ path, lines }) =>
        lines.map(
          ([first, last]) =>
            `not tested: ${path}:${first === last ? first : `${first}-${last}`}`,
        ),
      );
    }
    case "api-changes": {
      return [
        ...details.removed.map(({ name }) => `removed: ${name}`),
        ...details.changed.map(
          ({ name, before, after }) => `changed: ${name}: ${before} → ${after}`,
        ),
        ...(details.compatible ?? []).map(
          ({ name }) => `changed, compatible: ${name}`,
        ),
      ];
    }
    case "dependencies": {
      return describeDependencies(details);
    }
    // None, or of a server that knows more than this version of the CLI.
    default: {
      return [];
    }
  }
};

/** No pull request did it alone: each change was too small to be seen. */
const describeDrift = ({ metrics, drift }: NumbersReport): string[] => {
  const [headline] = metrics;
  if (!drift || !headline) return [];
  const value = formatMetricValue(drift.value, headline.unit);
  return [
    `slowly worse: ${headline.name} was ${value} on ${drift.since.slice(0, 10)}`,
  ];
};

/** Those a verdict is asked or given for; what is accepted is done with. */
const describeReview = ({ review }: NumbersReport): string[] => {
  // Undefined from a server older than this version of the CLI.
  if (!review || review.verdict === "accepted") return [];
  const state =
    review.verdict === null ? "for human review" : "changes requested";
  return review.changes.map(
    ({ name, unit, change }) =>
      `${state}: ${name} (${formatMetricChange(change, unit)})`,
  );
};

const describeNumbers = (report: NumbersReport): string[][] => [
  report.metrics
    .filter(({ exceeded }) => exceeded.length > 0)
    .map(describeMetric),
  describeReview(report),
  describeDrift(report),
  describeDetails(report.details),
];

const describeChange = ({
  storyId,
  title,
  name,
  variantKey,
  status,
  verdict,
}: StoryChange): string =>
  `${verdict === "changes-requested" ? "changes requested" : "for human review"}: ${title}/${name} (${variantKey}, ${status}) [${storyId}]`;

/** Those a verdict is asked or given for; the accepted ones are done with. */
const listOpenChanges = ({ status, changes }: StoriesReport): StoryChange[] =>
  status === "passing"
    ? []
    : changes.filter(
        (change) =>
          change.status !== "unstable" && change.verdict !== "accepted",
      );

const describeStories = (report: StoriesReport): string[][] => {
  const names = new Map(
    report.changes.map(({ storyId, title, name }) => [
      storyId,
      `${title}/${name}`,
    ]),
  );
  return [
    listOpenChanges(report)
      // What someone asked for comes first.
      .toSorted(
        (a, b) => Number(b.verdict !== null) - Number(a.verdict !== null),
      )
      .map(describeChange),
    report.comments.map(
      ({ storyId, login, text }) =>
        `${login} on ${names.get(storyId) ?? storyId}: ${text}`,
    ),
    describeFailures(report.failures).map((failure) => `failed: ${failure}`),
  ];
};

const describeReport = (report: CommitReport): string[] => {
  const { tool, project, status, summary, url } = report;
  const lists =
    report.tool === "visual"
      ? describeStories(report)
      : describeNumbers(report);
  const lines = lists.flatMap(limitLines);
  return [
    toLine(`${tool}/${project}: ${status}. ${summary}`),
    ...[...lines, ...(status === "passing" ? [] : [url])].map(
      (line) => `  ${toLine(line)}`,
    ),
  ];
};

/** For a person: a line per report, and under it what to fix or to review. */
export const describeReports = ({
  commit,
  pullRequest,
  status,
  reports,
}: CommitReports): string[] => {
  const name = `${commit.slice(0, 7)}${pullRequest === null ? "" : `, pull request ${pullRequest}`}`;
  if (reports.length === 0) return [`${name}: no report yet`];
  return [`${name}: ${status}`, ...reports.flatMap(describeReport)];
};
