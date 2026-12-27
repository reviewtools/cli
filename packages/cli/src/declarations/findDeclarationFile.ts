import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";

const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** Of the package itself, by its place: any other name is another package. */
export const isRelative = (specifier: string): boolean =>
  /^\.{1,2}(?:\/|$)/.test(specifier);

/** The declarations of `./button.js` are in `./button.d.ts`. */
export const findDeclarationFile = (
  from: string,
  specifier: string,
): string | undefined => {
  const path = resolve(dirname(from), specifier);
  const withoutExtension = path.replace(/(?:\.d)?\.[cm]?[jt]sx?$/, "");
  const [, moduleKind = ""] = /\.([cm]?)[jt]sx?$/.exec(path) ?? [];
  // Without an extension, as the file that asks for it.
  const [, ownKind = ""] = /\.d\.([cm]?)ts$/.exec(from) ?? [];
  const extensions = [...new Set([moduleKind, ownKind, "", "m", "c"])].map(
    (kind) => `.d.${kind}ts`,
  );
  return [
    ...extensions.map((extension) => `${withoutExtension}${extension}`),
    // Of a name that ends as an extension does.
    ...extensions.map((extension) => `${path}${extension}`),
    ...extensions.map((extension) => resolve(path, `index${extension}`)),
  ].find(isFile);
};
