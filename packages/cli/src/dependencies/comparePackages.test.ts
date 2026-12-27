import type { PackageVersion } from "@reviewtools/shared";
import { expect, test } from "vitest";
import { comparePackages } from "./comparePackages.ts";

/** Of `name@version`, direct with a `!` after. */
const list = (...keys: string[]): PackageVersion[] =>
  keys.map((key) => {
    const [name = "", version = ""] = key.replace("!", "").split("@");
    return { name, version, isDirect: key.endsWith("!") };
  });

test("a version that takes the place of another is a change", () => {
  expect(
    comparePackages(
      list("gone@1.0.0", "react@18.3.1!", "same@1.0.0"),
      list("new@1.0.0", "react@19.0.0!", "same@1.0.0", "asked@2.0.0!"),
    ),
  ).toEqual({
    added: list("asked@2.0.0!", "new@1.0.0"),
    removed: list("gone@1.0.0"),
    changed: [{ name: "react", from: "18.3.1", to: "19.0.0", isDirect: true }],
    duplicated: [],
  });
});

test("a change says if it is for development now", () => {
  const [react] = list("react@18.3.1!");
  const [next] = list("react@19.0.0!");
  const { changed } = comparePackages([react!], [{ ...next!, isDev: true }]);
  expect(changed).toEqual([
    {
      name: "react",
      from: "18.3.1",
      to: "19.0.0",
      isDirect: true,
      isDev: true,
    },
  ]);
});

test("among several versions, those of the same major go together", () => {
  expect(
    comparePackages(
      list("a@1.9.0", "a@2.0.0", "a@3.0.0"),
      list("a@1.10.0", "a@3.0.0", "a@4.0.0", "a@5.0.0"),
    ),
  ).toEqual({
    added: list("a@4.0.0"),
    removed: [],
    changed: [
      { name: "a", from: "1.9.0", to: "1.10.0", isDirect: false },
      { name: "a", from: "2.0.0", to: "5.0.0", isDirect: false },
    ],
    duplicated: [],
  });
});

test("says what is there in several versions now, and was not", () => {
  const { duplicated } = comparePackages(
    list("a@1.0.0", "b@1.0.0", "b@2.0.0"),
    list("a@1.0.0", "a@1.10.0", "a@1.9.0", "b@1.0.0", "b@3.0.0"),
  );
  expect(duplicated).toEqual([
    { name: "a", versions: ["1.10.0", "1.9.0", "1.0.0"] },
  ]);
});
