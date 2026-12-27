export interface CommandDefinition<Command> {
  /** One line, for the list of commands. */
  summary: string;
  usage: string;
  /** Throws a `TypeError` that says which option is wrong. */
  parse: (args: string[]) => Command;
}
