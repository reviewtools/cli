export type XmlEvent =
  | { kind: "close"; name: string }
  | { kind: "open"; name: string; attributes: ReadonlyMap<string, string> }
  | { kind: "text"; text: string };

const entities: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
};

const decode = (text: string): string =>
  text.replaceAll(
    /&(?:#(\d+)|#x([\da-f]+)|(amp|apos|gt|lt|quot));/gi,
    (entity, decimal?: string, hex?: string, name?: string) => {
      if (name) return entities[name.toLowerCase()] ?? entity;
      const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
      return code <= 0x10_ff_ff ? String.fromCodePoint(code) : entity;
    },
  );

const readAttributes = (text: string): ReadonlyMap<string, string> =>
  new Map(
    [...text.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(
      ([, name = "", double, single]) => [name, decode(double ?? single ?? "")],
    ),
  );

/** What is skipped, but for the text of a CDATA section. */
const sections = [
  { start: "<!--", end: "-->" },
  { start: "<![CDATA[", end: "]]>" },
  { start: "<?", end: "?>" },
  { start: "<!", end: ">" },
] as const;

/**
 * Enough of XML for a report that a tool wrote: neither validated, nor any
 * entity but those every document has.
 */
export function* readXml(xml: string): Generator<XmlEvent> {
  const tagRegex = /<(\/?)([^\s/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/y;
  let position = 0;
  while (position < xml.length) {
    const next = xml.indexOf("<", position);
    const start = next === -1 ? xml.length : next;
    if (start > position) {
      yield { kind: "text", text: decode(xml.slice(position, start)) };
    }
    if (start === xml.length) return;

    const section = sections.find((candidate) =>
      xml.startsWith(candidate.start, start),
    );
    if (section) {
      const contentStart = start + section.start.length;
      const found = xml.indexOf(section.end, contentStart);
      const contentEnd = found === -1 ? xml.length : found;
      if (section.start === "<![CDATA[") {
        yield { kind: "text", text: xml.slice(contentStart, contentEnd) };
      }
      position = contentEnd + section.end.length;
      continue;
    }

    tagRegex.lastIndex = start;
    const tag = tagRegex.exec(xml);
    if (!tag) {
      // No tag after all: read past the `<`.
      position = start + 1;
      continue;
    }
    const [text, closing, name = "", attributes = "", selfClosing] = tag;
    if (!closing) {
      yield { kind: "open", name, attributes: readAttributes(attributes) };
    }
    if (closing || selfClosing) yield { kind: "close", name };
    position = start + text.length;
  }
}
