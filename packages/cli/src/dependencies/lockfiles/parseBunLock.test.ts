import { expect, test } from "vitest";
import { parseBunLock } from "./parseBunLock.ts";

const content = `{
  "lockfileVersion": 1,
  "workspaces": {
    "": {
      "name": "app",
      "dependencies": {
        "react": "^19.0.0",
        "string-width-cjs": "npm:string-width@4",
      },
    },
    "packages/ui": {
      "name": "@scope/ui",
      "devDependencies": { "react": "^18.0.0", "forked": "github:owner/forked" },
    },
  },
  "trustedDependencies": ["odd,]"],
  "packages": {
    "@babel/core": ["@babel/core@7.29.0", "", { "dependencies": { "debug": "^4.1.0" } }, "sha512-a=="],

    "@scope/ui": ["@scope/ui@workspace:packages/ui"],

    "forked": ["forked@github:owner/forked#47ccb63", {}, "owner-forked-47ccb63"],

    "react": ["react@19.0.0", "", {}, "sha512-b=="],

    "string-width-cjs": ["string-width@4.2.3", "", {}, "sha512-c=="],

    "@scope/ui/react": ["react@18.3.1", "", {}, "sha512-d=="],
  }
}
`;

test("reads the packages, and who asks for them", () => {
  expect(parseBunLock(content, () => [])).toEqual([
    { name: "@babel/core", version: "7.29.0", isDirect: false },
    {
      name: "forked",
      version: "github:owner/forked#47ccb63",
      isDirect: true,
      isDev: true,
    },
    { name: "react", version: "19.0.0", isDirect: true },
    { name: "string-width", version: "4.2.3", isDirect: true },
    { name: "react", version: "18.3.1", isDirect: true, isDev: true },
  ]);
});

test("refuses what is not one", () => {
  expect(() => parseBunLock("{}", () => [])).toThrow("no lockfileVersion");
});
