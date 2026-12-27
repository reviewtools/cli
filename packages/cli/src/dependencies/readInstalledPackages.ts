import type { Dirent } from "node:fs";
import { lstat, readFile, readdir } from "node:fs/promises";
import { join, sep } from "node:path";
import type { AddedPackage, PackageVersion } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { mapInParallel } from "../files/mapInParallel.ts";

const parallelFiles = 16;

/** Where pnpm and Bun keep each package, beside links to what it needs. */
const stores = [".pnpm", ".bun"];

interface Manifest {
  version?: string;
  license?: unknown;
  licenses?: unknown;
}

const listDirectory = async (path: string): Promise<Dirent[]> => {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch {
    return [];
  }
};

const readManifest = async (
  directory: string,
): Promise<Manifest | undefined> => {
  try {
    const content = await readFile(join(directory, "package.json"), "utf8");
    return JSON.parse(content) as Manifest;
  } catch {
    return undefined;
  }
};

/** As `MIT`, or as old packages wrote it: an object, or a list of them. */
const readLicense = ({ license, licenses }: Manifest): string | undefined => {
  const names = [license ?? licenses].flat().flatMap((value: unknown) => {
    const name =
      typeof value === "object" && value !== null && "type" in value
        ? value.type
        : value;
    return typeof name === "string" && name !== "" ? [name] : [];
  });
  return names.length === 0
    ? undefined
    : names.join(" OR ").slice(0, metricReportLimits.licenseLength);
};

/** Without what it links to. */
const listFilesUnder = async (directory: string): Promise<string[]> => {
  const files: string[] = [];
  for (const entry of await listDirectory(directory)) {
    const path = join(directory, entry.name);
    if (entry.isFile()) files.push(path);
    if (entry.isDirectory()) files.push(...(await listFilesUnder(path)));
  }
  return files;
};

/** Without the packages installed inside, measured on their own. */
const measurePackage = async (directory: string): Promise<number> => {
  const nested = join(directory, "node_modules", sep);
  const files = await listFilesUnder(directory);
  const sizes = await mapInParallel({
    items: files.filter((path) => !path.startsWith(nested)),
    parallel: parallelFiles,
    run: async (path) => (await lstat(path)).size,
  });
  return sizes.reduce((total, size) => total + size, 0);
};

interface InstalledPackage {
  directory: string;
  manifest: Manifest;
}

/** Those with one of the names, by `name@version`, wherever they are nested. */
const findInstalled = async (
  modules: string,
  names: ReadonlySet<string>,
): Promise<Map<string, InstalledPackage>> => {
  const found = new Map<string, InstalledPackage>();

  const visitPackage = async (
    directory: string,
    name: string,
    isLink: boolean,
  ): Promise<void> => {
    if (names.has(name)) {
      const manifest = await readManifest(directory);
      const key = `${name}@${manifest?.version}`;
      if (manifest && !found.has(key)) found.set(key, { directory, manifest });
    }
    if (!isLink) await visitModules(join(directory, "node_modules"));
  };

  const visitModules = async (directory: string): Promise<void> => {
    for (const entry of await listDirectory(directory)) {
      const path = join(directory, entry.name);
      if (stores.includes(entry.name)) {
        for (const { name } of await listDirectory(path)) {
          await visitModules(join(path, name, "node_modules"));
        }
      } else if (entry.name.startsWith("@")) {
        for (const child of await listDirectory(path)) {
          await visitPackage(
            join(path, child.name),
            `${entry.name}/${child.name}`,
            child.isSymbolicLink(),
          );
        }
      } else if (!entry.name.startsWith(".") && !entry.isFile()) {
        await visitPackage(path, entry.name, entry.isSymbolicLink());
      }
    }
  };

  await visitModules(modules);
  return found;
};

interface ReadInstalledPackagesParams {
  /** Where the packages are installed: that of the lockfile. */
  directory: string;
  packages: readonly PackageVersion[];
}

/** What node_modules says of packages; nothing of those that are not there. */
export const readInstalledPackages = async ({
  directory,
  packages,
}: ReadInstalledPackagesParams): Promise<AddedPackage[]> => {
  if (packages.length === 0) return [];
  const installed = await findInstalled(
    join(directory, "node_modules"),
    new Set(packages.map(({ name }) => name)),
  );
  return mapInParallel({
    items: packages,
    parallel: 4,
    run: async (added): Promise<AddedPackage> => {
      const found = installed.get(`${added.name}@${added.version}`);
      if (!found) return added;
      const license = readLicense(found.manifest);
      return {
        ...added,
        bytes: await measurePackage(found.directory),
        ...(license === undefined ? {} : { license }),
      };
    },
  });
};
