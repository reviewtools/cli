import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CliError } from "../CliError.ts";
import type { DeclarationParser, SyntaxNode } from "./syntax.ts";
import { readKinds } from "./syntax.ts";

/** Of versions 5 and 6. */
interface ClassicTypeScript {
  SyntaxKind: Record<string, unknown>;
  ScriptTarget: { Latest: number };
  createSourceFile: (
    path: string,
    content: string,
    target: number,
  ) => { statements: readonly SyntaxNode[] };
}

/** `typescript/sync`, that talks to the compiler: another program. */
interface NativeTypeScript {
  API: new (options: { cwd: string }) => {
    createSourceFile: (
      path: string,
      content: string,
    ) => { sourceFile: { statements: readonly SyntaxNode[] } };
    close: () => void;
  };
}

interface FoundTypeScript {
  require: NodeJS.Require;
  version: string;
}

const findTypeScript = (cwd: string): FoundTypeScript => {
  // That of the project first: it wrote the declarations.
  for (const from of [join(cwd, "package.json"), import.meta.url]) {
    const require = createRequire(from);
    try {
      const { version } = require("typescript/package.json") as {
        version: string;
      };
      return { require, version };
    } catch {
      // Not installed there.
    }
  }
  throw new CliError(
    "TypeScript is needed to read declaration files: install `typescript` in this project",
  );
};

const importModule = async (path: string): Promise<unknown> =>
  import(pathToFileURL(path).href);

const loadClassic = async (
  require: NodeJS.Require,
): Promise<DeclarationParser> => {
  const { default: typescript } = (await importModule(
    require.resolve("typescript"),
  )) as { default: ClassicTypeScript };
  return {
    kinds: readKinds(typescript.SyntaxKind),
    parse: (path, content) =>
      typescript.createSourceFile(path, content, typescript.ScriptTarget.Latest)
        .statements,
    close: () => {},
  };
};

const loadNative = async (
  { require, version }: FoundTypeScript,
  cwd: string,
): Promise<DeclarationParser> => {
  let paths: { sync: string; ast: string };
  try {
    paths = {
      sync: require.resolve("typescript/sync"),
      ast: require.resolve("typescript/ast"),
    };
  } catch (error) {
    throw new CliError(
      `TypeScript ${version} cannot be used by another program: install version 5, 6, or 7.1 or later`,
      { cause: error },
    );
  }
  const { API } = (await importModule(paths.sync)) as NativeTypeScript;
  const { SyntaxKind } = (await importModule(paths.ast)) as {
    SyntaxKind: Record<string, unknown>;
  };
  const api = new API({ cwd });
  return {
    kinds: readKinds(SyntaxKind),
    parse: (path, content) =>
      api.createSourceFile(path, content).sourceFile.statements,
    close: () => api.close(),
  };
};

/** The TypeScript of the project, only to parse: it checks nothing. */
export const loadTypeScript = (cwd: string): Promise<DeclarationParser> => {
  const typescript = findTypeScript(cwd);
  return Number.parseInt(typescript.version, 10) < 7
    ? loadClassic(typescript.require)
    : loadNative(typescript, cwd);
};
