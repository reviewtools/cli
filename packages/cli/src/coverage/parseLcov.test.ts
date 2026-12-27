import { expect, test } from "vitest";
import { addCoverage, parseLcov } from "./parseLcov.ts";

test("reads the lines, the branches and the functions of each file", () => {
  const records = parseLcov(`TN:
SF:src/a.ts
FN:1,first
FN:5,9,second
FNDA:2,first
FNDA:0,second
FNF:2
DA:1,2
DA:2,0,checksum
BRDA:1,0,0,1
BRDA:1,0,1,-
end_of_record
SF:src/b.ts
DA:1,1
end_of_record
`);
  expect(records).toEqual([
    {
      source: "src/a.ts",
      lines: new Map([
        [1, 2],
        [2, 0],
      ]),
      branches: new Map([
        ["1,0,0", 1],
        ["1,0,1", 0],
      ]),
      functions: new Map([
        ["first", 2],
        ["second", 0],
      ]),
    },
    {
      source: "src/b.ts",
      lines: new Map([[1, 1]]),
      branches: new Map(),
      functions: new Map(),
    },
  ]);
});

test("two functions may have the same name", () => {
  const [record] = parseLcov(
    "SF:a.ts\r\nFN:1,render\r\nFN:9,render\r\nFNDA:3,render\r\nFNDA:0,render\r\n",
  );
  expect(record?.functions).toEqual(
    new Map([
      ["render", 3],
      ["render#1", 0],
    ]),
  );
});

test("reads the functions of LCOV 2", () => {
  const [record] = parseLcov("SF:a.c\nFNL:0,1,4\nFNA:0,7,main\n");
  expect(record?.functions).toEqual(new Map([["main", 7]]));
});

test("the hits of the same line are added", () => {
  const [total, added] = parseLcov(
    "SF:a.ts\nDA:1,0\nDA:2,1\nSF:a.ts\nDA:1,3\nDA:4,0\n",
  );
  if (!total || !added) throw new Error("Two records are expected");
  addCoverage(total, added);
  expect([...total.lines]).toEqual([
    [1, 3],
    [2, 1],
    [4, 0],
  ]);
});
