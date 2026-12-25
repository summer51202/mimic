import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();

function readProjectFile(path: string) {
  return readFileSync(`${projectRoot}/${path}`, "utf8");
}

describe("PWA cache policy", () => {
  it("does not precache public route documents with a fixed shell revision", () => {
    const nextConfig = readProjectFile("next.config.ts");
    const routeDocuments = ["/", "/features", "/privacy", "/terms", "/offline"];

    for (const routeDocument of routeDocuments) {
      expect(nextConfig).not.toMatch(
        new RegExp(
          String.raw`\{\s*url:\s*"${routeDocument.replace("/", String.raw`\/`)}"\s*,\s*revision:\s*publicShellRevision\s*\}`,
        ),
      );
    }
  });

  it("normalizes public precache asset URLs for browser-safe paths", () => {
    const nextConfig = readProjectFile("next.config.ts");

    expect(nextConfig).toContain('url: entry.url.replace(/\\\\/g, "/")');
  });

  it("precaches install icons with content-derived revisions", () => {
    const nextConfig = readProjectFile("next.config.ts");

    expect(nextConfig).toContain('createHash("sha256")');
    expect(nextConfig).toContain('"/pixel-ui/v1/icons/install-warm/icon-512.png"');
    expect(nextConfig).not.toContain("revision: publicShellRevision");
  });

  it("keeps private routes out of service-worker caching policy", () => {
    const nextConfig = readProjectFile("next.config.ts");
    const serviceWorker = readProjectFile("src/app/sw.ts");
    const privateTopLevelRoutePattern = /^\/(?:api|app)(?:\/|$)/;

    expect(nextConfig).toContain('!/^\\/(?:api|app)(?:\\/|$)/.test(url)');
    expect(privateTopLevelRoutePattern.test("/api/app/groups")).toBe(true);
    expect(privateTopLevelRoutePattern.test("/app/groups")).toBe(true);
    expect(nextConfig).toContain("!/\\/chunks\\/app\\/(?:api|app)\\//.test(url)");
    expect(serviceWorker).toContain(
      "^\\/(?:api|app|account|accounts|group|groups|invite|invites|fund|funds|transaction|transactions|settlement|settlements)(?:\\/|$)",
    );
    expect(serviceWorker).toContain(
      "^\\/_next\\/static\\/chunks\\/app\\/(?:api|app)\\/",
    );
  });

  it("never caches answers of an ended session: the login page has no cache rule (fix round 7)", () => {
    const serviceWorker = readProjectFile("src/app/sw.ts");

    expect(serviceWorker).toContain("matcher: isSameOriginPrivateRequest,\n    handler: new NetworkOnly(),");
    expect(serviceWorker).toContain("const publicPagePattern = /^\\/(?:$|features\\/?$|privacy\\/?$|terms\\/?$|offline\\/?$)/;");
  });

  it("provides an offline navigation fallback without precaching /offline", () => {
    const serviceWorker = readProjectFile("src/app/sw.ts");

    expect(serviceWorker).not.toContain('url: "/offline"');
    expect(serviceWorker).toContain("serwist.setCatchHandler");
    expect(serviceWorker).toContain('request.mode === "navigate"');
  });

  it("treats invitation codes as private cache material", () => {
    const serviceWorker = readProjectFile("src/app/sw.ts");
    const privateRoutePattern =
      /^\/(?:api|app|account|accounts|group|groups|invite|invites|fund|funds|transaction|transactions|settlement|settlements)(?:\/|$)/;

    expect(privateRoutePattern.test("/invite/abcDEF123_-4")).toBe(true);
    expect(serviceWorker).toContain("invite|invites");
  });

  it("caches Mimiku art only through the page-visual v1 rule", () => {
    const serviceWorker = readProjectFile("src/app/sw.ts");

    expect(serviceWorker).toContain("^\\/pixel-ui\\/v1\\/.+\\.png$");
    expect(serviceWorker).not.toContain("pixel-ui\\/characters");
    expect(serviceWorker).not.toContain("/brand/mimiku-");
  });

  it("keeps art by its whole address, and only under the version it really is (fix round 8)", () => {
    const serviceWorker = readProjectFile("src/app/sw.ts");

    // `?v=<sha256>` tells two contents of one file apart: nothing may drop the query from the key.
    expect(serviceWorker).not.toMatch(/ignoreSearch|cacheKeyWillBeUsed/);
    expect(serviceWorker).toMatch(
      /cacheName: "mimic-page-visual-v1",\s+plugins: \[\s+\{ cacheWillUpdate: keepOnlyOwnVersion \},/,
    );
  });
});
