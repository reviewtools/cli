/** What is read of the nodes of TypeScript, the same from version 5 to 7. */
export interface SyntaxNode {
  kind: number;
  /** With the spaces and the comments before. */
  pos: number;
  end: number;
  modifiers?: readonly SyntaxNode[];
  /** Of an identifier or of a string. */
  text?: string;
  name?: SyntaxNode;
  members?: readonly SyntaxNode[];
  /** Of a namespace. */
  body?: SyntaxNode;
  statements?: readonly SyntaxNode[];
  declarationList?: SyntaxNode;
  declarations?: readonly SyntaxNode[];
  /** Of an import or an export. */
  moduleSpecifier?: SyntaxNode;
  importClause?: SyntaxNode;
  namedBindings?: SyntaxNode;
  exportClause?: SyntaxNode;
  elements?: readonly SyntaxNode[];
  propertyName?: SyntaxNode;
  expression?: SyntaxNode;
  isExportEquals?: boolean;
}

const kindNames = [
  "ClassDeclaration",
  "Constructor",
  "DeclareKeyword",
  "DefaultKeyword",
  "ExportAssignment",
  "ExportDeclaration",
  "ExportKeyword",
  "Identifier",
  "ImportDeclaration",
  "ModuleDeclaration",
  "NamedExports",
  "NamespaceExportDeclaration",
  "NamespaceImport",
  "PrivateIdentifier",
  "PrivateKeyword",
  "StringLiteral",
  "VariableStatement",
] as const;

/** Their numbers change with the version of TypeScript. */
export type SyntaxKinds = Record<(typeof kindNames)[number], number>;

export const readKinds = (kinds: Record<string, unknown>): SyntaxKinds =>
  Object.fromEntries(
    kindNames.map((name) => [name, kinds[name]]),
  ) as SyntaxKinds;

export interface DeclarationParser {
  kinds: SyntaxKinds;
  /** The statements of a file. */
  parse: (path: string, content: string) => readonly SyntaxNode[];
  /** Ends the program that parses, when there is one. */
  close: () => void;
}
