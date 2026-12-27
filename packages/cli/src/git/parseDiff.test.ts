import { expect, test } from "vitest";
import { parseDiff } from "./parseDiff.ts";

const read = (diff: string): [path: string, lines: number[]][] =>
  [...parseDiff(diff)].map(([path, lines]) => [path, [...lines]]);

test("numbers the lines as in the new file", () => {
  expect(
    read(`diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -3 +3,2 @@ const a = 1;
-old
+new
+newer
@@ -10,2 +11,0 @@
-gone
-gone
@@ -20,0 +20 @@
+added
\\ No newline at end of file
diff --git a/src/b.ts b/src/b.ts
new file mode 100644
--- /dev/null
+++ b/src/b.ts
@@ -0,0 +1 @@
+first
`),
  ).toEqual([
    ["src/a.ts", [3, 4, 20]],
    ["src/b.ts", [1]],
  ]);
});

test("a changed line that looks like a header is not one", () => {
  expect(
    read(`--- a/a.sql
+++ b/a.sql
@@ -1,2 +1,2 @@
--- a/other
-@@ -1 +100 @@
+++ b/other
+@@ -1 +200 @@
@@ -9 +9 @@
-a
+b`),
  ).toEqual([["a.sql", [1, 2, 9]]]);
});

test("a deleted file has no line, and a path may hold a space", () => {
  expect(
    read(`--- a/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-gone
--- a/my file.ts\t
+++ b/my file.ts\t
@@ -1 +1 @@
-a
+b`),
  ).toEqual([["my file.ts", [1]]]);
});
