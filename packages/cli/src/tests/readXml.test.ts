import { expect, test } from "vitest";
import { readXml } from "./readXml.ts";

test("reads the tags, their attributes and the text", () => {
  expect([
    ...readXml(
      `<?xml version="1.0"?><!-- <a> --><!DOCTYPE a><a b="1 > 0" c='"' ><d/>text</a>`,
    ),
  ]).toEqual([
    {
      kind: "open",
      name: "a",
      attributes: new Map([
        ["b", "1 > 0"],
        ["c", '"'],
      ]),
    },
    { kind: "open", name: "d", attributes: new Map() },
    { kind: "close", name: "d" },
    { kind: "text", text: "text" },
    { kind: "close", name: "a" },
  ]);
});

test("decodes the entities, but in a CDATA section", () => {
  expect([
    ...readXml(
      "&lt;&gt;&amp;lt;&quot;&apos;&#10;&#x1b;&nbsp;&#x110000;<![CDATA[<a>&lt;]]>",
    ),
  ]).toEqual([
    { kind: "text", text: "<>&lt;\"'\n\u001B&nbsp;&#x110000;" },
    { kind: "text", text: "<a>&lt;" },
  ]);
});

test.each(["<", "<a", '<a b="', "<!-- ", "<![CDATA[a", "a < b"])(
  "comes to the end of %j",
  (xml) => {
    expect(() => [...readXml(xml)]).not.toThrow();
  },
);
