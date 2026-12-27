import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CliError } from "../CliError.ts";

export const readTextFile = async (
  cwd: string,
  path: string,
): Promise<string> => {
  try {
    return await readFile(resolve(cwd, path), "utf8");
  } catch (error) {
    throw new CliError(`Cannot read ${path}`, { cause: error });
  }
};
