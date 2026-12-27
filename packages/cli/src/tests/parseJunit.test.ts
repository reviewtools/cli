import { expect, test } from "vitest";
import { parseJunit } from "./parseJunit.ts";

test("reads a report of vitest", () => {
  expect(
    parseJunit(`<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="3" failures="1" errors="0" time="0.5">
    <testsuite name="src/add.test.ts" tests="3" failures="1" skipped="1">
        <testcase classname="src/add.test.ts" name="add &gt; adds" time="0.25">
        </testcase>
        <testcase classname="src/add.test.ts" name="carries" time="0.001">
            <failure message="expected 1 to be 2 // Object.is equality" type="AssertionError">
AssertionError: expected 1 to be 2
            </failure>
        </testcase>
        <testcase classname="src/add.test.ts" name="later" time="0">
            <skipped/>
        </testcase>
    </testsuite>
</testsuites>`),
  ).toEqual([
    {
      name: "src/add.test.ts > add > adds",
      milliseconds: 250,
      result: { status: "passed" },
    },
    {
      name: "src/add.test.ts > carries",
      milliseconds: 1,
      result: {
        status: "failed",
        message: "expected 1 to be 2 // Object.is equality",
      },
    },
    {
      name: "src/add.test.ts > later",
      milliseconds: 0,
      result: { status: "skipped" },
    },
  ]);
});

test("reads a report of jest-junit, without its colors", () => {
  expect(
    parseJunit(`<testsuites><testsuite name="add">
  <testcase classname="add carries" name="add carries" time="0.01">
    <failure>Error: \u001B[2mexpect(\u001B[22m&#x1b;[31mreceived&#x1b;[39m)
    at add.test.js:3:1</failure>
  </testcase></testsuite></testsuites>`),
  ).toEqual([
    {
      name: "add carries",
      milliseconds: 10,
      result: { status: "failed", message: "Error: expect(received)" },
    },
  ]);
});

test("reads a report of Playwright: what a test prints is not read", () => {
  expect(
    parseJunit(`<testsuites><testsuite name="a.spec.ts">
<testcase name="opens" classname="a.spec.ts" time="1.5">
<failure message="a.spec.ts:3:5 opens" type="FAILURE"><![CDATA[  [chromium] › a.spec.ts:3:5 ]]></failure>
<system-out><![CDATA[</testcase><testcase name="fake"><failure/>]]></system-out>
</testcase></testsuite></testsuites>`),
  ).toEqual([
    {
      name: "a.spec.ts > opens",
      milliseconds: 1500,
      result: { status: "failed", message: "a.spec.ts:3:5 opens" },
    },
  ]);
});

test("reads a report of pytest", () => {
  expect(
    parseJunit(`<testsuites><testsuite name="pytest" errors="1">
<testcase classname="tests.test_add" name="test_add" time="0.002"><failure message="AssertionError: assert 1 == 2&#10;  where 1 = add()">def test_add():</failure></testcase>
<testcase classname="tests.test_add" name="test_setup" time="0.001"><error message="failed on setup">trace</error></testcase>
</testsuite></testsuites>`)?.map(({ result }) => result),
  ).toEqual([
    { status: "failed", message: "AssertionError: assert 1 == 2" },
    { status: "failed", message: "failed on setup" },
  ]);
});

test("reads a report of surefire: a flaky test passed", () => {
  expect(
    parseJunit(`<testsuite name="com.example.AddTest" time="1,234.5">
  <testcase name="adds" classname="com.example.AddTest" time="1,234.5"/>
  <testcase name="flaky" classname="com.example.AddTest" time="0.1">
    <flakyFailure message="timeout" type="java.lang.Error"/>
  </testcase>
  <testcase name="fails" classname="com.example.AddTest">
    <failure type="java.lang.AssertionError"/>
  </testcase>
</testsuite>`),
  ).toEqual([
    {
      name: "com.example.AddTest > adds",
      milliseconds: 1_234_500,
      result: { status: "passed" },
    },
    {
      name: "com.example.AddTest > flaky",
      milliseconds: 100,
      result: { status: "passed" },
    },
    {
      name: "com.example.AddTest > fails",
      milliseconds: 0,
      result: { status: "failed", message: undefined },
    },
  ]);
});

test("another file is not a report", () => {
  expect(parseJunit("<html><body>testsuite</body></html>")).toBe(undefined);
  expect(parseJunit('<testsuites name="empty"/>')).toEqual([]);
});
