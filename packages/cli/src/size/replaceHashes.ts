const isHex = (piece: string): boolean =>
  /^[\da-f]{6,}$/i.test(piece) && /\d/.test(piece);

/** `react`, `base64`, `html2canvas`, `iPhone15`: one number at most. */
const hasOneNumber = (piece: string): boolean =>
  !isHex(piece) && piece.split(/\d+/).length <= 2;

/** Can be said: a vowel, and never five consonants in a row. */
const isSyllables = (letters: string): boolean =>
  letters.length <= 3 ||
  /^(?:html|http)$/i.test(letters) ||
  (/[aeiouy]/i.test(letters) && !/[^aeiouy]{5}/i.test(letters));

/** `react`, `README`, `DatePicker`, `parseURL`, `Vector3`, `3d`. */
const isWritten = (piece: string): boolean => {
  if (!hasOneNumber(piece)) return false;
  if (!/[A-Z]/.test(piece)) return true;
  const letters = piece.replace(/\d{1,4}$/, "");
  if (/^[A-Z]{1,4}$/.test(letters)) return true;
  if (letters !== piece && /[A-Z]$/.test(letters)) return false;
  return (
    /^(?:[a-z]{2,})?(?:[A-Z][a-z]{2,})*(?:[A-Z]{2,3})?$/.test(letters) &&
    letters.split(/(?=[A-Z])/).every(isSyllables)
  );
};

const isShortHash = (text: string, prefix: string): boolean => {
  const isWords = text.split(/[-_]/).every(isWritten);
  // Without a name before it, it may well be the name: `fromJSON`, `Matrix2D`.
  if (!/[\dA-Za-z]/.test(prefix)) {
    return !isWords && text.split(/\d+/).length > 2;
  }
  // Capitals alone, or nearly: esbuild writes them after a name.
  const isBase32 = /^[A-Z2-7]{8}$/.test(text) && /[a-z]/.test(prefix);
  return isBase32 || !isWords;
};

const replaceInSegment = (segment: string): string => {
  // The id of a build, a directory of Next.js.
  if (/^[\w-]{21}$/.test(segment) && /\d.*\d/.test(segment)) {
    if (!segment.split(/[-_]/).every(hasOneNumber)) return "[hash]";
  }
  return (
    segment
      // The 8 characters most bundlers end a name with. They may hold a `-` or a
      // `_`, so they are looked for before the name is split at those.
      .replace(
        /(^|[-._])([\w-]{8})(?=(?:\.[a-z]\w*)+$)/,
        (match, separator: string, text: string, offset: number) =>
          isShortHash(text, segment.slice(0, offset))
            ? `${separator}[hash]`
            : match,
      )
      .replaceAll(/[\dA-Za-z]{6,}/g, (text) =>
        hasOneNumber(text) ? text : "[hash]",
      )
  );
};

/**
 * Without the hashes of a bundler, so that a file keeps its name from one build
 * to the next: `assets/index-BxK3_9aZ.js` is `assets/index-[hash].js`.
 *
 * Nothing tells a hash for sure. One missed makes a file look new once in a
 * while; a word taken for one is shown as `[hash]`, and still followed.
 */
export const replaceHashes = (path: string): string =>
  path.split("/").map(replaceInSegment).join("/");
