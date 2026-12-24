import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "src");

function tsxFiles(directory = ""): string[] {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return tsxFiles(path);
    return path.endsWith(".tsx") && !path.includes(".test.") ? [path] : [];
  });
}

type Element = { at: string; tag: string; classes: string; attributes: Map<string, string> };

/** Every JSX element of the app, with the source text of its attributes. */
const elements: Element[] = tsxFiles().flatMap((path) => {
  const text = readFileSync(join(root, path), "utf8");
  const ast = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: Element[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const attributes = new Map(node.attributes.properties.filter(ts.isJsxAttribute)
        .map((item) => [item.name.getText(ast), item.initializer?.getText(ast) ?? ""]));
      found.push({
        at: `${path}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}`,
        tag: node.tagName.getText(ast),
        classes: attributes.get("className") ?? "",
        attributes,
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return found;
});
const withClass = (name: string) => elements.filter(({ classes }) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(classes));
const places = (items: Element[]) => items.map(({ at }) => at);

describe("look unify: one way to draw each control", () => {
  it("gives every pixel button one of the three levels", () => {
    const levels = /^\{?["'](primary|secondary|danger)["']\}?$/;
    const buttons = withClass("pixel-button").filter(({ at }) => !at.startsWith("shared/ui/pixel-button.tsx"));
    const components = elements.filter(({ tag }) => tag === "PixelButton");
    expect(buttons.length).toBeGreaterThan(5);
    expect(components.length).toBeGreaterThan(50);
    expect(places(buttons.filter(({ attributes }) => !levels.test(attributes.get("data-emphasis") ?? "")))).toEqual([]);
    // A computed level is checked by the type; it must never be missing.
    expect(places(components.filter(({ attributes }) => !attributes.has("emphasis")))).toEqual([]);
    expect(tsxFiles().filter((path) => /["'`]ghost["'`]/.test(readFileSync(join(root, path), "utf8")))).toEqual([]);
  });

  it("lets every choice state whether it is chosen", () => {
    const choices = withClass("pixel-choice");
    expect(choices.length).toBeGreaterThanOrEqual(8);
    expect(places(choices.filter(({ attributes }) => !attributes.has("aria-pressed") && !attributes.has("aria-current")))).toEqual([]);
  });

  it("leaves recording to the floating button on the pages that have it", () => {
    // The floating button opens these pages' record dialog itself; links from other pages use ?quick=1.
    for (const [path, open] of [
      ["features/personal-expenses/personal-page.tsx", "setDialog('expense')"],
      ["features/shared-expenses/shared-workspace.tsx", "setDialog('expense')"],
      ["features/pooled-funds/pooled-workspace.tsx", "setDialog('expense')"],
    ]) {
      const source = readFileSync(join(root, path), "utf8");
      expect(source).toContain("quick && !previousQuick.current");
      expect(source).toContain("useQuickAction(");
      expect(places(elements.filter(({ at, tag, attributes }) => at.startsWith(`${path}:`) && tag === "PixelButton"
        && /primary/.test(attributes.get("emphasis") ?? "") && (attributes.get("onClick") ?? "").includes(open)))).toEqual([]);
    }
  });

  it("gives the form pages, which have no floating button, a gold submit button", () => {
    for (const path of ["features/groups/group-form.tsx", "features/invitations/invite-create-panel.tsx",
      "features/invitations/join-group-form.tsx", "features/settings/settings-form.tsx"]) {
      expect(elements.filter(({ at, attributes }) => at.startsWith(`${path}:`) && /primary/.test(attributes.get("emphasis") ?? "")
        && attributes.get("type")?.includes("submit"))).toHaveLength(1);
    }
  });

  it("keeps the floating button the only bright gold on its pages", () => {
    const paths = ["app/app/groups/page.tsx", "features/groups/group-detail.tsx", "shared/ui/app-route-state.tsx"];
    for (const path of paths) expect(elements.some(({ at }) => at.startsWith(`${path}:`))).toBe(true);
    expect(places(elements.filter(({ at, attributes }) => paths.some((path) => at.startsWith(`${path}:`))
      && /primary/.test(`${attributes.get("emphasis") ?? ""}${attributes.get("data-emphasis") ?? ""}`)))).toEqual([]);
  });
});
