import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import { createExportLister } from "./listExports.ts";
import { loadTypeScript } from "./loadTypeScript.ts";
import type { DeclarationParser } from "./syntax.ts";

let parser: DeclarationParser;
let repository: TestRepository;

/** The signature of each export of `index.d.ts`. */
const list = (files: Record<string, string>): Record<string, string> => {
  for (const [path, content] of Object.entries(files)) {
    repository.write(path, content);
  }
  const { cwd } = repository;
  const exports = createExportLister({ parser, cwd })(join(cwd, "index.d.ts"));
  return Object.fromEntries(
    exports.map(({ name, signature }) => [name, signature]),
  );
};

beforeAll(async () => {
  parser = await loadTypeScript(process.cwd());
});

afterAll(() => {
  parser.close();
});

beforeEach(() => {
  repository = createTestRepository();
});

afterEach(() => {
  repository.remove();
});

test("values and types, with their overloads and their members", () => {
  expect(
    list({
      "index.d.ts": `
/** é 漢字 */
export declare const a: string, b: 1;
export declare function open<T>(path: T): void;
export declare function open(path: string, mode: number): void;
export interface Options<T = string> { readonly port: T; close(): void; }
export type Name = "a" | "b";
export declare enum Color { Red = 0 }
export declare abstract class Server<T> extends Base<T> implements Closable {
  #private;
  private secret;
  private static count: number;
  protected port: number;
  static create(): Server<string>;
  private constructor();
}
export declare namespace inner { class Hidden { private x; y: 1 } }
interface Internal {}
declare module "other" { interface Added {} }
declare global { interface Window { a: 1 } }
export {};
`,
    }),
  ).toEqual({
    a: "const a: string",
    b: "const b: 1",
    open: "function open<T>(path: T): void\nfunction open(path: string, mode: number): void",
    Options:
      "interface Options<T = string> { readonly port: T; close(): void }",
    Name: 'type Name = "a" | "b"',
    Color: "enum Color { Red = 0 }",
    Server:
      "abstract class Server<T> extends Base<T> implements Closable { protected port: number; static create(): Server<string>; private constructor() }",
    inner: "namespace inner { class Hidden { y: 1 } }",
  });
});

test("how a build names and exports things changes nothing", () => {
  const expected = {
    createServer: "function createServer(options: Options): void",
    Options: "interface Options { port: number }",
    default: "class default {}",
  };
  expect(
    list({
      "index.d.ts": `
export declare function createServer(options: Options): void;
export interface Options { port: number }
export default class Server {}
`,
    }),
  ).toEqual(expected);
  expect(
    list({
      "index.d.ts": `
import { n as Options$1 } from "./chunk-1a2b.js";
declare function e(options: Options): void;
declare class Server {}
export { e as createServer, type Options$1 as Options, Server as default };
`,
      "chunk-1a2b.d.ts":
        "interface Options$1 { port: number }\nexport { Options$1 as n };",
    }),
  ).toEqual(expected);
});

test("follows what is exported from the other files of the package", () => {
  expect(
    list({
      "index.d.ts": `
export * from "./types.js";
export { default as Button, type Props } from "./button";
export { default } from "./button";
export * from "./circle.mjs";
export declare const own: 1;
`,
      "types.d.ts": "export type A = 1; export declare const own: 2;",
      "button/index.d.ts": `
export interface Props {}
declare const _default: (props: Props) => void;
export default _default;
`,
      "circle.d.mts": 'export * from "./index.js"; export type B = 2;',
    }),
  ).toEqual({
    A: "type A = 1",
    own: "const own: 1",
    B: "type B = 2",
    Button: "const Button: (props: Props) => void",
    Props: "interface Props {}",
    default: "const default: (props: Props) => void",
  });
});

test("another package is not opened", () => {
  expect(
    list({
      "index.d.ts": `
import React, { type FC, useState as state } from "react";
import * as all from "all";
export * from "everything";
export * as named from "@scope/named";
export { a, b as c } from "other/sub";
export { React, FC, state, all };
`,
    }),
  ).toEqual({
    '* from "everything"': 'export * from "everything"',
    named: 'export * as named from "@scope/named"',
    a: 'export { a } from "other/sub"',
    c: 'export { b as c } from "other/sub"',
    React: 'export { default as React } from "react"',
    FC: 'export { FC } from "react"',
    state: 'export { useState as state } from "react"',
    all: 'export * as all from "all"',
  });
});

test("a module exported under a name is listed once", () => {
  expect(
    list({
      "index.d.ts": `
import * as shapes from "./shapes.js";
export * from "./core.js";
export * as z from "./core.js";
export { shapes };
`,
      "core.d.ts": "export type A = 1;",
      "shapes.d.ts":
        'export type Square = 1; export * as again from "./shapes.js";',
    }),
  ).toEqual({
    A: "type A = 1",
    z: 'export * as z from "./core.js"',
    "shapes.Square": "type Square = 1",
    "shapes.again": 'export * as again from "./shapes.js"',
  });
});

test("what `export =` holds is exported by name", () => {
  expect(
    list({
      "index.d.ts": `
export = server;
export as namespace Server;
declare function server(): void;
declare namespace server { const port: number; type Options = {} }
`,
    }),
  ).toEqual({
    "export =": "function server(): void",
    port: "const port: number",
    Options: "type Options = {}",
  });
});

test("everything is exported when nothing says what is", () => {
  expect(
    list({ "index.d.ts": "declare const a: 1;\nexport type B = 2;" }),
  ).toEqual({ a: "const a: 1", B: "type B = 2" });
});

test("says which file is missing", () => {
  expect(() => list({ "index.d.ts": 'export * from "./gone.js";' })).toThrow(
    "No declaration file for ./gone.js, that index.d.ts exports from: build the package first",
  );
});
