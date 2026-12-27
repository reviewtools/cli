import type {
  CommitInput,
  MetricReportInput,
  MetricTool,
} from "@reviewtools/shared";
import { createApiClient } from "../api/createApiClient.ts";
import { limitReachedMessage } from "../api/limitReachedMessage.ts";
import { readServer } from "../api/readServer.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import { readCommit } from "../git/readCommit.ts";
import { describeMetricReport } from "./describeMetricReport.ts";

export interface RunContext {
  cwd: string;
  env: NodeJS.ProcessEnv;
}

interface CreateMetricReporterParams extends ProjectCommand, RunContext {
  tool: MetricTool;
}

type MeasuredReport = Pick<
  MetricReportInput,
  "coverage" | "details" | "exports" | "metrics" | "packages" | "skipsReview"
>;

export interface MetricReporter {
  /** What the report is about, and what it may be compared with. */
  commit: CommitInput;
  /** On the base branch, outside a pull request. */
  isMainline: boolean;
  /** Sends the report, and prints what moved. */
  send: (report: MeasuredReport) => Promise<void>;
}

/** Created before anything is measured: what can be wrong is said first. */
export const createMetricReporter = ({
  cwd,
  env,
  tool,
  project,
  baseBranch,
  pullRequest,
}: CreateMetricReporterParams): MetricReporter => {
  const client = createApiClient(readServer(env));
  const commit = readCommit({ cwd, env, baseBranch, pullRequest });
  const isMainline =
    commit.pullRequest === undefined && commit.branch === baseBranch;
  return {
    commit,
    isMainline,
    send: async ({
      metrics,
      details,
      exports,
      coverage,
      packages,
      skipsReview,
    }) => {
      const report = await client.createMetricReport({
        ...commit,
        tool,
        project,
        isMainline,
        metrics,
        ...(skipsReview ? { skipsReview } : {}),
        ...(details ? { details } : {}),
        ...(exports ? { exports } : {}),
        ...(coverage ? { coverage } : {}),
        ...(packages ? { packages } : {}),
      });
      if (!report) {
        console.warn(limitReachedMessage);
        return;
      }
      console.log(report.url);
      for (const line of describeMetricReport(report)) console.log(line);
    },
  };
};
