/** Undefined when the option is not given: GitHub Actions says it then. */
export const parsePullRequest = (
  value: string | undefined,
): number | undefined => {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(number)) {
    throw new TypeError("--pull-request must be the number of a pull request");
  }
  return number;
};
