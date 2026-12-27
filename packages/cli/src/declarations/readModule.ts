import { formatCode } from "./formatCode.ts";
import type { DeclarationParser, SyntaxKinds, SyntaxNode } from "./syntax.ts";

/** Where what a module exports, or imports, comes from. */
export type Origin =
  | { kind: "local"; name: string }
  | { kind: "module"; specifier: string; name: string }
  /** Everything another module exports, under one name. */
  | { kind: "namespace"; specifier: string };

export interface DeclarationModule {
  /**
   * By the name they have in the module, their signature under the one they are
   * exported with. Several for the overloads of a function, for instance.
   */
  declarations: Map<string, ((name: string) => string)[]>;
  imports: Map<string, Origin>;
  exports: Map<string, Origin>;
  /** Modules it exports everything from. */
  stars: string[];
}

/** The name `export =` goes by. */
export const exportEquals = "export =";

interface Cut {
  start: number;
  end: number;
  replacement: string;
}

const cutCode = (
  content: string,
  { pos, end }: SyntaxNode,
  cuts: readonly Cut[],
): string => {
  let code = "";
  let index = pos;
  for (const cut of cuts.toSorted((a, b) => a.start - b.start)) {
    code += `${content.slice(index, cut.start)} ${cut.replacement}`;
    index = cut.end;
  }
  return formatCode(code + content.slice(index, end));
};

const hasModifier = (node: SyntaxNode, kind: number): boolean =>
  node.modifiers?.some((modifier) => modifier.kind === kind) ?? false;

/** Those of the classes, in the namespaces too. */
const listPrivateMembers = (
  node: SyntaxNode,
  kinds: SyntaxKinds,
): SyntaxNode[] => {
  if (node.kind === kinds.ClassDeclaration) {
    return (node.members ?? []).filter(
      (member) =>
        // One that is private keeps others from creating the class.
        member.kind !== kinds.Constructor &&
        (hasModifier(member, kinds.PrivateKeyword) ||
          member.name?.kind === kinds.PrivateIdentifier),
    );
  }
  const inside = [
    ...(node.statements ?? []),
    ...(node.body ? [node.body] : []),
  ];
  return inside.flatMap((child) => listPrivateMembers(child, kinds));
};

interface ReadModuleParams {
  parser: DeclarationParser;
  path: string;
  content: string;
}

export const readModule = ({
  parser: { kinds, parse },
  path,
  content,
}: ReadModuleParams): DeclarationModule => {
  const module: DeclarationModule = {
    declarations: new Map(),
    imports: new Map(),
    exports: new Map(),
    stars: [],
  };
  const statements = parse(path, content);
  // In a declaration file, everything is exported when nothing says what is.
  const isAllExported = !statements.some(
    ({ kind }) =>
      kind === kinds.ExportDeclaration || kind === kinds.ExportAssignment,
  );

  const declare = (name: string, write: (name: string) => string): void => {
    const written = module.declarations.get(name) ?? [];
    module.declarations.set(name, [...written, write]);
  };

  const readImport = ({ importClause, moduleSpecifier }: SyntaxNode): void => {
    const specifier = moduleSpecifier?.text;
    if (!importClause || specifier === undefined) return;
    const { name, namedBindings } = importClause;
    if (name?.text !== undefined) {
      module.imports.set(name.text, {
        kind: "module",
        specifier,
        name: "default",
      });
    }
    if (namedBindings?.kind === kinds.NamespaceImport) {
      module.imports.set(namedBindings.name!.text!, {
        kind: "namespace",
        specifier,
      });
      return;
    }
    for (const element of namedBindings?.elements ?? []) {
      const local = element.name!.text!;
      module.imports.set(local, {
        kind: "module",
        specifier,
        name: element.propertyName?.text ?? local,
      });
    }
  };

  const readExport = ({ exportClause, moduleSpecifier }: SyntaxNode): void => {
    const specifier = moduleSpecifier?.text;
    if (!exportClause) {
      if (specifier !== undefined) module.stars.push(specifier);
      return;
    }
    if (exportClause.kind !== kinds.NamedExports) {
      module.exports.set(exportClause.name!.text!, {
        kind: "namespace",
        specifier: specifier!,
      });
      return;
    }
    for (const { name, propertyName } of exportClause.elements ?? []) {
      const exported = name!.text!;
      const local = propertyName?.text ?? exported;
      module.exports.set(
        exported,
        specifier === undefined
          ? { kind: "local", name: local }
          : { kind: "module", specifier, name: local },
      );
    }
  };

  const readAssignment = (statement: SyntaxNode): void => {
    const { expression, isExportEquals } = statement;
    const exported = isExportEquals ? exportEquals : "default";
    if (expression?.kind === kinds.Identifier) {
      module.exports.set(exported, { kind: "local", name: expression.text! });
      return;
    }
    declare(exported, () => cutCode(content, statement, []));
    module.exports.set(exported, { kind: "local", name: exported });
  };

  const readVariables = (statement: SyntaxNode, isExported: boolean): void => {
    const list = statement.declarationList!;
    const variables = list.declarations ?? [];
    // `const`, or another keyword.
    const keyword = content.slice(list.pos, variables[0]?.pos);
    for (const variable of variables) {
      const name = variable.name!;
      if (name.text === undefined) continue;
      declare(name.text, (exported) =>
        formatCode(
          `${keyword} ${exported}${content.slice(name.end, variable.end)}`,
        ),
      );
      if (isExported) {
        module.exports.set(name.text, { kind: "local", name: name.text });
      }
    }
  };

  const readDeclaration = (
    statement: SyntaxNode,
    isExported: boolean,
  ): void => {
    const { name, modifiers = [] } = statement;
    const isDefault = hasModifier(statement, kinds.DefaultKeyword);
    // `declare module "other"` and `declare global` are about other modules.
    if (name?.kind === kinds.StringLiteral) return;
    if (statement.kind === kinds.ModuleDeclaration && name?.text === "global") {
      return;
    }
    const local = name?.text ?? (isDefault ? "default" : undefined);
    if (local === undefined) return;
    const exportModifiers = [
      kinds.ExportKeyword,
      kinds.DeclareKeyword,
      kinds.DefaultKeyword,
    ];
    declare(local, (exported) =>
      cutCode(content, statement, [
        ...modifiers
          .filter(({ kind }) => exportModifiers.includes(kind))
          .map(({ pos, end }) => ({ start: pos, end, replacement: "" })),
        ...(name
          ? [{ start: name.pos, end: name.end, replacement: exported }]
          : []),
        ...listPrivateMembers(statement, kinds).map(({ pos, end }) => ({
          start: pos,
          end,
          replacement: "",
        })),
      ]),
    );
    if (isExported) {
      module.exports.set(isDefault ? "default" : local, {
        kind: "local",
        name: local,
      });
    }
  };

  const read = (statement: SyntaxNode, isExported: boolean): void => {
    switch (statement.kind) {
      case kinds.ImportDeclaration: {
        return readImport(statement);
      }
      case kinds.ExportDeclaration: {
        return readExport(statement);
      }
      case kinds.ExportAssignment: {
        return readAssignment(statement);
      }
      case kinds.VariableStatement: {
        return readVariables(statement, isExported);
      }
      // `export as namespace React`: the name of a global variable.
      case kinds.NamespaceExportDeclaration: {
        return undefined;
      }
      default: {
        return readDeclaration(statement, isExported);
      }
    }
  };

  /** `export = React`, whose namespace holds what others import by name. */
  const equals = statements.find(({ isExportEquals }) => isExportEquals)
    ?.expression?.text;
  for (const statement of statements) {
    const isEquals =
      equals !== undefined &&
      statement.kind === kinds.ModuleDeclaration &&
      statement.name?.text === equals;
    if (isEquals) {
      for (const child of statement.body?.statements ?? []) read(child, true);
    } else {
      read(
        statement,
        isAllExported || hasModifier(statement, kinds.ExportKeyword),
      );
    }
  }
  // Nothing but its namespace.
  if (equals !== undefined && !module.declarations.has(equals)) {
    if (!module.imports.has(equals)) module.exports.delete(exportEquals);
  }
  return module;
};
