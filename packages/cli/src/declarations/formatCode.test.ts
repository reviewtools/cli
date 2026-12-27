import { expect, test } from "vitest";
import { formatCode } from "./formatCode.ts";

test.each([
  [
    `interface Options {
  /** Where to listen; // not a comment inside one */
  port?: number; // 80
  "a-b": string;
}`,
    'interface Options { port?: number; "a-b": string }',
  ],
  ["interface Empty {\n}", "interface Empty {}"],
  [
    `function open(
  path: string,
  options?: Options,
): void;`,
    "function open(path: string, options?: Options): void",
  ],
  [
    `type Status =
  | 'failing'
  | "it's"
  | "passing";`,
    'type Status = "failing" | "it\'s" | "passing"',
  ],
  ["type A = (\n  | B\n  | C\n)[]", "type A = (B | C)[]"],
  ["type F = <T,>(a: T) => T", "type F = <T>(a: T) => T"],
  ["type A = [first: B, C];", "type A = [first: B, C]"],
  [
    "type Path = `/*  ${Name extends `a  ${'}'}` ? 1 : 2}  //x`;  // end",
    "type Path = `/*  ${Name extends `a  ${'}'}` ? 1 : 2}  //x`",
  ],
])("%j", (code, formatted) => {
  expect(formatCode(code)).toBe(formatted);
  // Whatever formatted it before.
  expect(formatCode(formatted)).toBe(formatted);
});
