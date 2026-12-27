/** The end of a path says more than its start. */
export const cutPath = (path: string, maxLength: number): string =>
  path.length > maxLength ? `…${path.slice(1 - maxLength)}` : path;
