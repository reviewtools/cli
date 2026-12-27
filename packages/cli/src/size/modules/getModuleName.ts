import { posix, relative, resolve, sep } from "node:path";

/** Of one's own sources: enough to tell its parts, few enough to follow. */
const folderLevels = 2;

interface GetModuleNameParams {
  /** As the bundler wrote it in the source map. */
  source: string;
  /** Where the source map is. */
  directory: string;
  cwd: string;
}

/** From where the command runs, whatever the bundler puts before. */
const cleanPath = ({ source, directory, cwd }: GetModuleNameParams): string => {
  // Rollup and Vite mark so the modules they make up.
  const virtual = source.lastIndexOf("\0");
  if (virtual !== -1) return source.slice(virtual + 1);
  if (/^[a-z][\w+.-]+:\/\//i.test(source) && !source.startsWith("file:")) {
    return (
      source
        // `webpack://name/./src`, `turbopack:///[project]/src`
        .replace(/^[^:]+:\/\/[^/]*\//, "")
        // A layer of webpack: `(app-pages-browser)/./src`
        .replace(/^(?:\([\w-]+\)|\[[\w-]+\])\//, "")
    );
  }
  const path = source.replace(/^file:\/\/[^/]*/, "");
  return relative(cwd, resolve(directory, path)).split(sep).join("/");
};

/**
 * The npm package a source belongs to, as `react-dom` or `@scope/name`, else its
 * folder, as `src/components/`.
 */
export const getModuleName = (params: GetModuleNameParams): string => {
  const source = params.source.replaceAll("\\", "/").replace(/\?.*$/s, "");
  const [, packageName] =
    /(?:^|.*\/|\0)node_modules\/((?:@[^/]+\/)?[^/]+)/s.exec(source) ?? [];
  if (packageName !== undefined) return packageName;
  // What webpack leaves out of the bundle: a `require` of its own.
  if (/(?:^|\/)external /.test(source)) return "webpack/";
  const path = posix
    .normalize(cleanPath({ ...params, source }))
    // Of another package of a monorepo.
    .replace(/^(?:\.\.\/)+/, "")
    .replace(/^\//, "");
  const folders = path.split("/").slice(0, -1).slice(0, folderLevels);
  return `${folders.join("/") || "."}/`;
};
