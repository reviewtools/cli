import type {
  LockfileParser,
  Manifest,
  RequestedPackages,
} from "./LockfileParser.ts";
import type { DirectPackages, PackageReference } from "./packageKeys.ts";
import {
  isLocal,
  listPackages,
  splitKey,
  splitManifest,
  toKey,
} from "./packageKeys.ts";

interface Block {
  /** What is asked for, as `react@^19.0.0`. */
  descriptors: string[];
  fields: Record<string, string>;
  dependencies: RequestedPackages;
}

const unquote = (text: string): string => text.replace(/^"(.*)"$/, "$1");

/**
 * The blocks of both formats: a line of descriptors, then the fields. Classic
 * writes `version "1.0.0"`, Berry `version: 1.0.0`.
 */
const readBlocks = (content: string): Block[] => {
  const blocks: Block[] = [];
  let list = "";
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    // A key that is too long for YAML is written `? key`, then `:`.
    if (line === "" || line === ":" || line.startsWith("#")) continue;
    if (!line.startsWith(" ")) {
      const key = line.startsWith("? ") ? line.slice(2) : line.slice(0, -1);
      if (!line.startsWith("? ") && !line.endsWith(":")) {
        throw new TypeError(`line ${index + 1} is not one of a lockfile`);
      }
      blocks.push({
        descriptors: key
          .split(/"?, "?/)
          .map((text) => text.replaceAll('"', "")),
        fields: {},
        dependencies: {},
      });
      continue;
    }
    const block = blocks.at(-1);
    const [, indent = "", key = "", value = ""] =
      /^( +)("[^"]+"|[^\s":]+):?(?: (.*))?$/.exec(line) ?? [];
    if (!block) continue;
    if (indent.length === 2) {
      list = value === "" ? unquote(key) : "";
      block.fields[unquote(key)] = unquote(value);
    } else if (list === "dependencies") {
      block.dependencies[unquote(key)] = unquote(value);
    }
  }
  return blocks;
};

/** The packages asked for, among those each descriptor is resolved to. */
const listDirectKeys = (
  requested: readonly RequestedPackages[],
  resolved: ReadonlyMap<string, PackageReference>,
): Set<string> => {
  const keys = new Set<string>();
  for (const packages of requested) {
    for (const [name, range] of Object.entries(packages)) {
      const found =
        resolved.get(`${name}@${range}`) ??
        // What Berry adds, and older versions of it leave out here.
        resolved.get(`${name}@npm:${range}`);
      if (found) {
        keys.add(toKey(found));
      } else if (!isLocal(range)) {
        // A `resolutions` field changed the range: any version may be the one.
        for (const reference of resolved.values()) {
          if (reference.name === name) keys.add(toKey(reference));
        }
      }
    }
  }
  return keys;
};

/** Yarn installs no peer: a package.json that has one does not ask for it. */
const listManifestKeys = (
  manifests: readonly Manifest[],
  resolved: ReadonlyMap<string, PackageReference>,
): DirectPackages<Set<string>> => {
  const requested = manifests.map(({ peerDependencies, ...manifest }) =>
    splitManifest(manifest),
  );
  return {
    runtime: listDirectKeys(
      requested.map(({ runtime }) => runtime),
      resolved,
    ),
    dev: listDirectKeys(
      requested.map(({ dev }) => dev),
      resolved,
    ),
  };
};

const parseClassic: LockfileParser = (content, readManifests) => {
  const resolved = new Map<string, PackageReference>();
  for (const { descriptors, fields } of readBlocks(content)) {
    const { version } = fields;
    if (version === undefined) throw new TypeError("a package has no version");
    for (const descriptor of descriptors) {
      const { name, version: range } = splitKey(descriptor) ?? {
        name: descriptor,
        version: "",
      };
      if (isLocal(range)) continue;
      const alias = range.startsWith("npm:")
        ? splitKey(range.slice("npm:".length))
        : undefined;
      // Of a git repository or a url: its version may stay when it moves.
      const isElsewhere = !range.startsWith("npm:") && /[/:]/.test(range);
      resolved.set(descriptor, {
        name: alias?.name ?? name,
        version: isElsewhere ? (fields.resolved ?? version) : version,
      });
    }
  }
  return listPackages(
    resolved.values(),
    listManifestKeys(readManifests(), resolved),
  );
};

/** What a package of Berry is resolved to: `react@npm:19.0.0`. */
const readBerryReference = ({
  resolution = "",
  version = "",
}: Record<string, string>): PackageReference | undefined => {
  const { name, version: source } = splitKey(resolution) ?? {};
  if (name === undefined || source === undefined || version === "") {
    throw new TypeError("a package has no resolution");
  }
  if (isLocal(source)) return undefined;
  const isElsewhere = !/^(?:npm|patch|exec):/.test(source);
  return { name, version: isElsewhere ? source : version };
};

/**
 * It holds the packages of the repository too, and what they ask for, but not
 * which of it is for development.
 */
const parseBerry: LockfileParser = (content, readManifests) => {
  const resolved = new Map<string, PackageReference>();
  const requested: RequestedPackages[] = [];
  for (const { descriptors, fields, dependencies } of readBlocks(content)) {
    if (descriptors[0] === "__metadata") continue;
    if (fields.resolution?.includes("@workspace:")) {
      requested.push(dependencies);
      continue;
    }
    const reference = readBerryReference(fields);
    if (!reference) continue;
    for (const descriptor of descriptors) resolved.set(descriptor, reference);
  }
  const directKeys = listDirectKeys(requested, resolved);
  const { runtime, dev } = listManifestKeys(readManifests(), resolved);
  const devKeys = directKeys.intersection(dev).difference(runtime);
  return listPackages(resolved.values(), {
    runtime: directKeys.difference(devKeys),
    dev: devKeys,
  });
};

export const parseYarnLock: LockfileParser = (content, readManifests) => {
  if (/^__metadata:$/m.test(content)) return parseBerry(content, readManifests);
  if (content.includes("# yarn lockfile v1")) {
    return parseClassic(content, readManifests);
  }
  throw new TypeError("it does not say its version");
};
