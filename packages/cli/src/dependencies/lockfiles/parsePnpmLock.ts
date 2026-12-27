import type { LockfileParser } from "./LockfileParser.ts";
import type { PackageReference } from "./packageKeys.ts";
import { isLocal, listPackages, splitKey } from "./packageKeys.ts";

const unquote = (text: string): string => text.replace(/^(['"])(.*)\1$/, "$2");

/** `/react-dom@19.0.0(react@19.0.0)`: a slash in v6, and what it is used with. */
const cleanKey = (key: string): string =>
  unquote(key).replace(/^\//, "").replace(/\(.*$/, "");

/** `4.2.3`, or `string-width@4.2.3` when it is installed under another name. */
const toDirectKey = (name: string, version: string): string =>
  /^(?:@[^/]+\/)?[^@/:]+@/.test(version) ? version : `${name}@${version}`;

/** Of a package of the workspace, or of v6 without one. */
const directGroups = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
];

/** Reads the two sections it needs of the YAML that pnpm writes, in v6 and v9. */
export const parsePnpmLock: LockfileParser = (content) => {
  // A first document may lock pnpm itself.
  const document = content.split(/^---$/m).at(-1)!;
  const [, version] = /^lockfileVersion: ['"]?(\d+)/m.exec(document) ?? [];
  if (version !== "6" && version !== "9") {
    throw new TypeError(
      version === undefined
        ? "no lockfileVersion"
        : `version ${version} is not supported: 6 and 9 are`,
    );
  }

  const references: PackageReference[] = [];
  const direct = { runtime: new Set<string>(), dev: new Set<string>() };
  let section = "";
  /** The one of `directGroups` that holds the line, or another key. */
  let group = "";
  /** The last key that holds others: a dependency, when its version follows. */
  let name = "";
  /** A package of v6 that is not of a registry has its name inside. */
  let unnamed: string | undefined;
  for (const line of document.split(/\r?\n/)) {
    const [, indent = "", key = "", value = ""] =
      /^( *)('[^']+'|"[^"]+"|.+?):(?: (.*))?$/.exec(line) ?? [];
    if (indent === "") {
      if (key !== "") {
        section = key;
        group = key;
      }
    } else if (section === "packages") {
      if (indent.length === 2) {
        const cleaned = cleanKey(key);
        const reference = splitKey(cleaned);
        unnamed = reference || isLocal(cleaned) ? undefined : cleaned;
        if (reference && !isLocal(reference.version)) {
          references.push(reference);
        }
      } else if (key === "name" && unnamed !== undefined) {
        references.push({ name: unquote(value), version: unnamed });
        const directKey = `${unquote(value)}@${unnamed}`;
        if (!direct.dev.has(directKey)) direct.runtime.add(directKey);
        unnamed = undefined;
      }
    } else if (section === "importers" && indent.length <= 4) {
      group = key;
    } else if (directGroups.includes(group)) {
      if (key === "version") {
        const cleaned = cleanKey(value);
        if (!isLocal(cleaned)) {
          direct[group === "devDependencies" ? "dev" : "runtime"].add(
            toDirectKey(name, cleaned),
          );
        }
      } else if (value === "") {
        name = unquote(key);
      }
    }
  }
  if (references.length === 0 && /^packages:$/m.test(document)) {
    throw new TypeError("no package in its packages");
  }
  return listPackages(references, direct);
};
