import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { json } from "node:stream/consumers";
import type {
  CommitReports,
  Metric,
  MetricReportInput,
} from "@reviewtools/shared";
import { compareForTests } from "./compareForTests.ts";

export interface ReceivedRequest {
  method: string | undefined;
  url: string | undefined;
  authorization: string | undefined;
  body: unknown;
}

interface StartFakeApiParams {
  /** Those of the base branch. */
  base?: Metric[];
  /** Answers that a limit is reached. */
  isLimitReached?: boolean;
  /** What a commit says, one answer after the other; the last one stays. */
  commitReports?: CommitReports[];
  /** By path, after `/api/cli`. */
  images?: Record<string, string>;
}

export interface FakeApi {
  /** What a command reads to send there. */
  env: NodeJS.ProcessEnv;
  requests: ReceivedRequest[];
  close: () => Promise<void>;
}

/** Stands for the server in the tests of the commands. */
export const startFakeApi = async ({
  base = [],
  isLimitReached = false,
  commitReports = [],
  images = {},
}: StartFakeApiParams = {}): Promise<FakeApi> => {
  const requests: ReceivedRequest[] = [];
  const remainingReports = [...commitReports];
  const server = createServer((request, response) => {
    const answer = async (): Promise<void> => {
      const { method, url = "", headers } = request;
      const body = method === "GET" ? undefined : await json(request);
      requests.push({
        method,
        url,
        authorization: headers.authorization,
        body,
      });
      if (isLimitReached) {
        response
          .writeHead(402)
          .end('{"error":"quota-reached","message":"come back tomorrow"}');
      } else if (method === "POST" && url === "/api/cli/metric-reports") {
        const { metrics } = body as MetricReportInput;
        response.writeHead(201).end(
          JSON.stringify({
            reportId: "report",
            url: "https://reviewtools.example/metrics/report",
            ...compareForTests({ base, head: metrics }),
          }),
        );
      } else if (method === "GET" && url.startsWith("/api/cli/commits/")) {
        const [reports] = remainingReports;
        if (remainingReports.length > 1) remainingReports.shift();
        response.writeHead(200).end(JSON.stringify(reports));
      } else if (method === "GET") {
        const image = images[url.replace("/api/cli", "")];
        response.writeHead(image === undefined ? 404 : 200).end(image);
      } else {
        response.writeHead(method === "PUT" ? 202 : 404).end();
      }
    };
    void answer();
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    env: {
      CI: "true",
      REVIEWTOOLS_URL: `http://127.0.0.1:${port}`,
      REVIEWTOOLS_TOKEN: "secret",
    },
    requests,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
};
