import type { LockfileParser } from "./LockfileParser.ts";
import { parseBunLock } from "./parseBunLock.ts";
import { parsePackageLock } from "./parsePackageLock.ts";
import { parsePnpmLock } from "./parsePnpmLock.ts";
import { parseYarnLock } from "./parseYarnLock.ts";

/** By the name of the file. */
const parsers: Record<string, LockfileParser> = {
  "pnpm-lock.yaml": parsePnpmLock,
  "package-lock.json": parsePackageLock,
  "yarn.lock": parseYarnLock,
  "bun.lock": parseBunLock,
};

export const lockfileNames: readonly string[] = Object.keys(parsers);

export const getLockfileParser = (name: string): LockfileParser | undefined =>
  Object.hasOwn(parsers, name) ? parsers[name] : undefined;
