import { readFileSync } from "node:fs";
import { relative } from "node:path";
import type { ApiExport } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { findDeclarationFile, isRelative } from "./findDeclarationFile.ts";
import type { DeclarationModule, Origin } from "./readModule.ts";
import { exportEquals, readModule } from "./readModule.ts";
import type { DeclarationParser } from "./syntax.ts";

/** An origin, and the file that says it. */
interface LocatedOrigin {
  path: string;
  origin: Origin;
}

interface ListedModule {
  origins: Map<string, LocatedOrigin>;
  /** Itself, and those it exports everything from. */
  paths: Set<string>;
}

/** What a module exports under one name, left for the end. */
interface PendingNamespace extends ApiExport {
  path: string;
}

interface CreateExportListerParams {
  parser: DeclarationParser;
  cwd: string;
}

/**
 * Lists what a declaration file exports, with the declaration of each, followed
 * to the file of the package that holds it. Another package is not opened: the
 * result does not depend on what is installed.
 */
export const createExportLister = ({
  parser,
  cwd,
}: CreateExportListerParams): ((entry: string) => ApiExport[]) => {
  const modules = new Map<string, DeclarationModule>();
  const read = (path: string): DeclarationModule => {
    const known = modules.get(path);
    if (known) return known;
    const content = readFileSync(path, "utf8");
    const module = readModule({ parser, path, content });
    modules.set(path, module);
    return module;
  };

  const find = (from: string, specifier: string): string => {
    const path = findDeclarationFile(from, specifier);
    if (path !== undefined) return path;
    throw new CliError(
      `No declaration file for ${specifier}, that ${relative(cwd, from)} exports from: build the package first`,
    );
  };

  /** Fills the paths with the modules met, each once: they may form a circle. */
  const readOrigins = (
    path: string,
    paths: Set<string>,
  ): Map<string, LocatedOrigin> => {
    const { exports, stars } = read(path);
    const origins = new Map<string, LocatedOrigin>();
    paths.add(path);
    for (const specifier of stars) {
      if (!isRelative(specifier)) {
        const origin: Origin = { kind: "namespace", specifier };
        origins.set(`* from "${specifier}"`, { path, origin });
        continue;
      }
      const target = find(path, specifier);
      if (paths.has(target)) continue;
      for (const [name, origin] of readOrigins(target, paths)) {
        if (name !== "default" && !origins.has(name)) origins.set(name, origin);
      }
    }
    // Its own win over those.
    for (const [name, origin] of exports) origins.set(name, { path, origin });
    return origins;
  };

  const listed = new Map<string, ListedModule>();
  const list = (path: string): ListedModule => {
    const known = listed.get(path);
    if (known) return known;
    const paths = new Set<string>();
    const module = { origins: readOrigins(path, paths), paths };
    listed.set(path, module);
    return module;
  };

  /** Follows an origin to the declaration, or to a whole module. */
  const describe = (
    name: string,
    { path, origin }: LocatedOrigin,
    /** On the way here: modules may well import one another. */
    steps: readonly string[] = [],
  ): ApiExport | PendingNamespace => {
    const exported =
      name === exportEquals && origin.kind !== "namespace"
        ? origin.name
        : name.slice(name.lastIndexOf(".") + 1);
    if (origin.kind === "local") {
      const { declarations, imports } = read(path);
      const written = declarations.get(origin.name);
      if (written) {
        const lines = written.map((write) => write(exported));
        return { name, signature: lines.join("\n") };
      }
      const imported = imports.get(origin.name);
      if (imported) return describe(name, { path, origin: imported }, steps);
      // Of the global scope.
      return { name, signature: `export { ${origin.name} as ${exported} }` };
    }

    const { specifier } = origin;
    if (origin.kind === "namespace") {
      const isEverything = name.endsWith(`* from "${specifier}"`);
      const signature = `export *${isEverything ? "" : ` as ${exported}`} from "${specifier}"`;
      return isRelative(specifier)
        ? { name, signature, path: find(path, specifier) }
        : { name, signature };
    }

    const renamed = origin.name === exported ? "" : ` as ${exported}`;
    const signature = `export { ${origin.name}${renamed} } from "${specifier}"`;
    if (!isRelative(specifier)) return { name, signature };
    const { origins } = list(find(path, specifier));
    const next =
      origins.get(origin.name) ??
      (origin.name === "default" ? origins.get(exportEquals) : undefined);
    const step = `${path}:${origin.name}`;
    // Another package holds it, or the modules turn in circles.
    if (!next || steps.includes(step)) return { name, signature };
    return describe(name, next, [...steps, step]);
  };

  return (entry) => {
    const exports: ApiExport[] = [];
    const pending: PendingNamespace[] = [];
    const opened = new Set<string>();
    const open = (path: string, prefix: string): void => {
      const { origins, paths } = list(path);
      for (const openedPath of paths) opened.add(openedPath);
      for (const [name, origin] of origins) {
        const described = describe(`${prefix}${name}`, origin);
        if ("path" in described) pending.push(described);
        else exports.push(described);
      }
    };

    open(entry, "");
    for (;;) {
      // By name: the order of the statements means nothing.
      pending.sort((a, b) => (a.name < b.name ? -1 : 1));
      const next = pending.shift();
      if (!next) return exports;
      const { path, ...reference } = next;
      // What it holds is listed once: `export * as z` beside `export *`.
      if (opened.has(path)) exports.push(reference);
      else open(path, `${reference.name}.`);
    }
  };
};
