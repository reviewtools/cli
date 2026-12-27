/** What signs the requests sent to the server. */
export interface Credentials {
  /** The token to send now. */
  read: () => Promise<string>;
  /**
   * Leaves out a token the server refused: the next one read is new. Absent for
   * a secret, which stays the same.
   */
  forget?: (refusedToken: string) => void;
  /** What to do about it when the server refuses the token. */
  refusedMessage: string;
}

/** The token of a repository, kept in the secrets of a CI. */
export const createSecretCredentials = (token: string): Credentials => ({
  read: () => Promise.resolve(token),
  refusedMessage: "REVIEWTOOLS_TOKEN is not the token of a repository",
});
