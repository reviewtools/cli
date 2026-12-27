/** Something the caller can fix: shown as is, without a stack. */
export class CliError extends Error {
  override name = "CliError";
}
