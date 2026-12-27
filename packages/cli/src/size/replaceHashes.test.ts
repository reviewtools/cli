import { expect, test } from "vitest";
import { replaceHashes } from "./replaceHashes.ts";

test.each([
  ["index-3fa9c1.js", "index-[hash].js"],
  ["index.BxK3_9aZ.js", "index.[hash].js"],
  ["assets/index-BxK3-9aZ.js", "assets/index-[hash].js"],
  ["DatePicker-DkZqWv_-.css", "DatePicker-[hash].css"],
  ["index-BxKqZaTf.js", "index-[hash].js"],
  ["3fa9c1d2.js", "[hash].js"],
  ["BxK3_9aZ.js", "[hash].js"],
  ["chunk-XQZJKWPL.js", "chunk-[hash].js"],
  ["main.3fa9c1d2.chunk.js.map", "main.[hash].chunk.js.map"],
  ["chunks/117-9d5e0e5b1b0c8d4f.js", "chunks/117-[hash].js"],
  ["entry_3fa9c1d2b4.js", "entry_[hash].js"],
  [
    "_next/static/Xk3_dF9aQ2-bTz0PqLm7w/_buildManifest.js",
    "_next/static/[hash]/_buildManifest.js",
  ],
])("%s holds a hash", (path, expected) => {
  expect(replaceHashes(path)).toBe(expected);
});

test.each([
  "jquery-migrate.js",
  "chunk-vendors.js",
  "index-react.js",
  "index-DatePicker.js",
  "chunk-HtmlView.js",
  "fromJSON.js",
  "parseURL.js",
  "Matrix2D.js",
  "polyfills-es2015.js",
  "vendor-base64.js",
  "html2canvas.min.js",
  "i18next.js",
  "react-dom.production.min.js",
  "date-fns-tz.js",
  "icon_home_24.svg",
  "inter-latin-400.woff2",
  "jquery-3.7.1.min.js",
  "CHANGELOG.md",
  "app/[locale]/page.js",
])("%s holds none", (path) => {
  expect(replaceHashes(path)).toBe(path);
});
