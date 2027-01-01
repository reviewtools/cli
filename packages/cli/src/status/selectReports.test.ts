import { expect, test } from "vitest";
import {
  createTestChange,
  createTestNumbers,
  createTestReports,
  createTestStories,
} from "../testing/createTestReports.ts";
import type { ReportSelection } from "./selectReports.ts";
import { selectReports } from "./selectReports.ts";

const everything: ReportSelection = {
  tool: undefined,
  project: undefined,
  stories: [],
};

const commit = createTestReports({
  status: "failing",
  reports: [
    createTestNumbers({ status: "failing" }),
    createTestNumbers({ tool: "api", project: "ui" }),
    createTestStories({
      changes: [
        createTestChange(),
        createTestChange({ variantKey: "light-desktop" }),
        createTestChange({ storyId: "ui-modal--open" }),
      ],
      comments: [
        {
          storyId: "ui-modal--open",
          login: "camille",
          text: "Too wide",
          created: "2026-01-15T10:00:00.000Z",
        },
      ],
    }),
  ],
});

const select = (selection: Partial<ReportSelection>) => {
  const { status, reports } = selectReports(commit, {
    ...everything,
    ...selection,
  });
  return {
    status,
    names: reports.map(({ tool, project }) => `${tool}/${project}`),
    reports,
  };
};

test("everything is the commit as it is", () => {
  expect(selectReports(commit, everything)).toBe(commit);
});

test("the status is that of what was asked for", () => {
  expect(select({ project: "ui" })).toMatchObject({
    status: "waiting",
    names: ["api/ui", "visual/ui"],
  });
  expect(select({ tool: "api" })).toMatchObject({
    status: "passing",
    names: ["api/ui"],
  });
  expect(select({ tool: "tests" })).toMatchObject({
    status: "pending",
    names: [],
  });
});

test("a story comes in all its variants, without the others nor the numbers", () => {
  const { names, reports } = select({ stories: ["ui-button--preview"] });
  expect(names).toEqual(["visual/ui"]);
  expect(reports[0]).toMatchObject({
    changes: [{ variantKey: "light-mobile" }, { variantKey: "light-desktop" }],
    comments: [],
  });
});
