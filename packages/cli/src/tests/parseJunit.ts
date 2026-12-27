import { stripVTControlCharacters } from "node:util";
import { readXml } from "./readXml.ts";

export type TestResult =
  | { status: "failed"; message: string | undefined }
  | { status: "passed" }
  | { status: "skipped" };

export interface TestCase {
  name: string;
  milliseconds: number;
  result: TestResult;
}

const readFirstLine = (text: string | undefined): string | undefined =>
  stripVTControlCharacters(text ?? "")
    .split(/[\n\r]+/)
    .map((line) => line.trim())
    .find((line) => line !== "");

/** Some tools write `1,234.5`, and some no time at all. */
const readMilliseconds = (time: string | undefined): number => {
  const seconds = Number((time ?? "").replaceAll(",", ""));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
};

const readName = (attributes: ReadonlyMap<string, string>): string => {
  const parts = [attributes.get("classname"), attributes.get("name")];
  // jest-junit writes the same text in both.
  const names = [
    ...new Set(parts.flatMap((part) => readFirstLine(part) ?? [])),
  ];
  return names.join(" > ") || "Unnamed test";
};

/** Undefined when it is not a JUnit report. */
export const parseJunit = (xml: string): TestCase[] | undefined => {
  const tests: TestCase[] = [];
  let hasSuite = false;
  let test: TestCase | undefined;
  /** Text of the failure being read. */
  let failureText: string | undefined;
  for (const event of readXml(xml)) {
    if (event.kind === "text") {
      if (failureText !== undefined) failureText += event.text;
      continue;
    }
    const { kind, name } = event;
    const isFailure = name === "failure" || name === "error";
    if (kind === "open") {
      if (name === "testsuite" || name === "testsuites") hasSuite = true;
      if (name === "testcase") {
        test = {
          name: readName(event.attributes),
          milliseconds: readMilliseconds(event.attributes.get("time")),
          result: { status: "passed" },
        };
      }
      if (!test) continue;
      if (name === "skipped" && test.result.status === "passed") {
        test.result = { status: "skipped" };
      }
      if (isFailure && test.result.status !== "failed") {
        const message = readFirstLine(event.attributes.get("message"));
        test.result = { status: "failed", message };
        if (message === undefined) failureText = "";
      }
    } else if (test && name === "testcase") {
      tests.push(test);
      test = undefined;
    } else if (test && isFailure && failureText !== undefined) {
      test.result = { status: "failed", message: readFirstLine(failureText) };
      failureText = undefined;
    }
  }
  return hasSuite ? tests : undefined;
};
