import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buddyArt } from "@/shared/buddy/buddy-art";

// The service worker keeps /pixel-ui/v1/*.png for 30 days by address (docs/design/pixel-regression-standard.md §8).
const served = "web/public/pixel-ui/v1/";
const repository = path.resolve(process.cwd(), "..");
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: repository, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });

/** Null without the history (a shallow checkout, no git): there is nothing to compare with. */
function readHistory() {
  try {
    if (git("rev-parse", "--is-shallow-repository").trim() !== "false") return null;
    return git("log", "--format=", "--raw", "--no-abbrev", "--no-renames", "HEAD", "--", served);
  } catch {
    return null;
  }
}

/** Every PNG that has had more than one content under its name, changes not committed yet included. */
function overwrittenIn(history: string, uncommitted: string) {
  const contents = new Map<string, Set<string>>();
  for (const line of history.split("\n")) {
    const [, blob, file] = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w+\t(.+\.png)$/.exec(line) ?? [];
    if (file && !/^0+$/.test(blob)) contents.set(file, (contents.get(file) ?? new Set()).add(blob));
  }
  return [...new Set([
    ...[...contents].filter(([, blobs]) => blobs.size > 1).map(([file]) => file),
    ...uncommitted.split("\n").filter((file) => file.endsWith(".png")),
  ])].map((file) => file.slice(served.length)).sort();
}

/** Served files that only `buddy-art.ts` names, each with the version of its present content in the address. */
function versionedFiles() {
  return new Set(Object.values(buddyArt).flatMap(({ sheets }) => Object.values(sheets)).flatMap(({ source }) => {
    const [address, version] = source.split("?v=");
    const file = address.replace("/pixel-ui/v1/", "");
    const sha256 = createHash("sha256").update(readFileSync(path.join(repository, served, file))).digest("hex");
    expect(version, file).toBe(sha256.slice(0, 8));
    // The other files are also used by the scenes, without a version.
    return file.startsWith("mimiku/buddy/") ? [file] : [];
  }));
}

describe("art that is served already", () => {
  const history = readHistory();

  it.skipIf(history === null)("does not change under its name, unless its address has a version", () => {
    const versioned = versionedFiles();
    const uncommitted = git("diff", "--name-only", "--diff-filter=M", "HEAD", "--", served);
    expect(overwrittenIn(history!, uncommitted).filter((file) => !versioned.has(file)),
      "changed in place: give the file a new name or a versioned address").toEqual([]);
  });

  it("finds an overwritten file, also one that was deleted in between", () => {
    const [none, one, two] = ["0", "1", "2"].map((digit) => digit.repeat(40));
    const line = (from: string, to: string, status: string, file: string) => `:100644 100644 ${from} ${to} ${status}\t${served}${file}`;
    expect(overwrittenIn([
      line(one, two, "M", "changed.png"), line(none, one, "A", "changed.png"),
      line(none, two, "A", "again.png"), line(one, none, "D", "again.png"), line(none, one, "A", "again.png"),
      line(none, one, "A", "once.png"), line(one, two, "M", "data.json"),
    ].join("\n"), `${served}now.png\n`)).toEqual(["again.png", "changed.png", "now.png"]);
  });

  it("names the buddy's own art in one place, so that no address without a version is left", () => {
    const source = path.join(process.cwd(), "src");
    const users = readdirSync(source, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => readFileSync(path.join(source, file), "utf8").includes("mimiku/buddy/"))
      .map((file) => file.replaceAll("\\", "/"));
    expect(users).toEqual(["shared/buddy/buddy-art.ts"]);
  });
});
