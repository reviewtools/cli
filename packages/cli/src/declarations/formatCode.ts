/** Up to the end of the template, whose `${}` may hold others. */
const findTemplateEnd = (code: string, start: number): number => {
  let index = start + 1;
  while (index < code.length && code[index] !== "`") {
    if (code[index] === "\\") index += 2;
    else if (code.startsWith("${", index))
      index = findBraceEnd(code, index + 2);
    else index++;
  }
  return index + 1;
};

const findStringEnd = (code: string, start: number): number => {
  let index = start + 1;
  while (index < code.length && code[index] !== code[start]) {
    index += code[index] === "\\" ? 2 : 1;
  }
  return index + 1;
};

/** After the brace that closes the one before `start`. */
const findBraceEnd = (code: string, start: number): number => {
  let depth = 1;
  let index = start;
  while (index < code.length && depth > 0) {
    const character = code[index]!;
    if (character === "`") index = findTemplateEnd(code, index);
    else if (/["']/.test(character)) index = findStringEnd(code, index);
    else {
      if (character === "{") depth++;
      if (character === "}") depth--;
      index++;
    }
  }
  return index;
};

interface Token {
  text: string;
  hasSpaceBefore: boolean;
}

/** Words, strings, and each other character alone; comments are spaces. */
const readTokens = (code: string): Token[] => {
  const tokens: Token[] = [];
  let hasSpaceBefore = false;
  let index = 0;
  while (index < code.length) {
    const [space] =
      /^(?:\s+|\/\/.*|\/\*[^]*?\*\/)/.exec(code.slice(index)) ?? [];
    if (space !== undefined) {
      hasSpaceBefore = true;
      index += space.length;
      continue;
    }
    let end = index + 1;
    if (code[index] === "`") end = findTemplateEnd(code, index);
    else if (/["']/.test(code[index]!)) end = findStringEnd(code, index);
    else
      while (/[\w$]/.test(code[index]!) && /[\w$]/.test(code[end] ?? "")) end++;
    tokens.push({ text: code.slice(index, end), hasSpaceBefore });
    hasSpaceBefore = false;
    index = end;
  }
  return tokens;
};

/** `'a'` is `"a"`. */
const normalizeQuotes = (text: string): string =>
  /^'[^"\\]*'$/.test(text) ? `"${text.slice(1, -1)}"` : text;

/**
 * The same text for the same code, whatever the formatter of the project does: on
 * one line, without comments nor what is optional at the end of a list.
 */
export const formatCode = (code: string): string => {
  let formatted = "";
  const tokens = readTokens(code);
  for (const [index, { text, hasSpaceBefore }] of tokens.entries()) {
    const next = tokens[index + 1]?.text;
    if (text === ";" && (next === "}" || next === undefined)) continue;
    if (text === "," && next !== undefined && ")]}>".includes(next)) continue;
    // Before the first of a list of types, on lines of their own.
    if (/^[|&]$/.test(text) && /(?:^|[=(<[:,?|&]|=>)$/.test(formatted))
      continue;

    const isEmpty = formatted.endsWith("{") && text === "}";
    const isInside =
      !isEmpty &&
      (formatted.endsWith("{") || (text === "}" && formatted !== ""));
    const isTight = /[([<]$/.test(formatted) || /^[)\],;>]$/.test(text);
    const isAfterArrow = formatted.endsWith("=") && text === ">";
    const hasSpace =
      isInside || (hasSpaceBefore && !isEmpty && (!isTight || isAfterArrow));
    formatted += `${hasSpace && formatted !== "" ? " " : ""}${normalizeQuotes(text)}`;
  }
  return formatted;
};
