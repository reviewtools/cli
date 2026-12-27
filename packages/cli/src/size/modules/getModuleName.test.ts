import { expect, test } from "vitest";
import { getModuleName } from "./getModuleName.ts";

test.each([
  ["../../node_modules/react-dom/cjs/react-dom.js", "react-dom"],
  ["webpack://app/./node_modules/@scope/name/index.js?1a2b", "@scope/name"],
  [
    "../../node_modules/.pnpm/react@19.0.0/node_modules/react/index.js",
    "react",
  ],
  ["../../node_modules/a/node_modules/b/index.js", "b"],
  [String.raw`..\..\node_modules\react\index.js`, "react"],
  ["\0/app/node_modules/react/index.js?commonjs-module", "react"],
  ["../../src/components/forms/Input.tsx", "src/components/"],
  ["../../src/main.ts", "src/"],
  ["../../index.ts", "./"],
  ["/app/src/pages/home.ts", "src/pages/"],
  ["file:///app/src/pages/home.ts", "src/pages/"],
  // Of a package beside this one.
  ["../../../shared/src/index.ts", "shared/src/"],
  ["webpack://app/./src/components/Button.tsx", "src/components/"],
  ["webpack:///./src/index.ts", "src/"],
  ["webpack://_N_E/(app-pages-browser)/./src/app/page.tsx", "src/app/"],
  ["turbopack:///[project]/src/app/page.tsx", "src/app/"],
  ["webpack://app/webpack/runtime/define property getters", "webpack/runtime/"],
  ["webpack://app/webpack/bootstrap", "webpack/"],
  ['webpack://app/external commonjs "next/dist/server"', "webpack/"],
  ["../../\0vite/preload-helper.js", "vite/"],
])("%j is in %s", (source, name) => {
  expect(
    getModuleName({ source, directory: "/app/dist/assets", cwd: "/app" }),
  ).toBe(name);
});
