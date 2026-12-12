import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { pathToRegexp } = require("path-to-regexp-updated");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function readRepoFile(relPath) {
  return readFileSync(join(ROOT, relPath), "utf8");
}

function readPngDimensions(relPath) {
  const buf = readFileSync(join(ROOT, relPath));
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < sig.length; i++) {
    assert.equal(buf[i], sig[i], `${relPath} must have PNG signature`);
  }
  assert.equal(buf.toString("ascii", 12, 16), "IHDR", `${relPath} must start with IHDR`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test("index.html sets canonical, SEO, Open Graph, Twitter, manifest, and JSON-LD for trendingnostr.com", () => {
  const html = readRepoFile("index.html");

  assert.equal(
    html.includes("trendingnostr.vercel.app"),
    false,
    "index.html must not reference legacy trendingnostr.vercel.app"
  );

  const requiredSnippets = [
    "<title>Trending Nostr — Live Feed of Top Nostr Notes</title>",
    '<link rel="canonical" href="https://trendingnostr.com/" />',
    '<meta\n      name="robots"\n      content="index, follow, max-image-preview:large, max-snippet:-1"\n    />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="en_US" />',
    '<meta property="og:url" content="https://trendingnostr.com/" />',
    'content="https://trendingnostr.com/og-image.jpg"',
    '<meta property="og:image:type" content="image/jpeg" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta name="twitter:url" content="https://trendingnostr.com/" />',
    '<link rel="manifest" href="/site.webmanifest" />',
  ];

  for (const snippet of requiredSnippets) {
    assert.ok(html.includes(snippet), `index.html missing expected snippet: ${snippet}`);
  }

  // Verify og:image, og:image:secure_url, and twitter:image all point to og-image.jpg.
  const ogImageMatches = html.match(/https:\/\/trendingnostr\.com\/og-image\.jpg/g) ?? [];
  assert.ok(
    ogImageMatches.length >= 4,
    `Expected og:image, og:image:secure_url, twitter:image, and JSON-LD image to reference og-image.jpg (found ${ogImageMatches.length})`
  );

  // Verify JSON-LD parses cleanly and includes WebSite and WebApplication.
  const jsonLdMatch = html.match(
    /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/
  );
  assert.ok(jsonLdMatch, "index.html must include JSON-LD script");
  const jsonLd = JSON.parse(jsonLdMatch[1]);
  assert.equal(jsonLd["@context"], "https://schema.org");
  assert.ok(Array.isArray(jsonLd["@graph"]), "JSON-LD must contain @graph");
  const types = new Set(jsonLd["@graph"].map((node) => node["@type"]));
  assert.ok(types.has("WebSite"), "JSON-LD @graph must include WebSite");
  assert.ok(types.has("WebApplication"), "JSON-LD @graph must include WebApplication");
});

test("public/og-image.jpg is an optimized JPEG under 300 KB and legacy og-image.png is removed", () => {
  assert.equal(
    existsSync(join(ROOT, "public/og-image.png")),
    false,
    "public/og-image.png should be removed after conversion to JPEG"
  );

  const jpgPath = join(ROOT, "public/og-image.jpg");
  assert.ok(existsSync(jpgPath), "public/og-image.jpg must exist");
  const stats = statSync(jpgPath);
  assert.ok(
    stats.size > 0 && stats.size < 300_000,
    `public/og-image.jpg should be under 300 KB (got ${stats.size} bytes)`
  );

  const bytes = readFileSync(jpgPath);
  assert.equal(bytes[0], 0xff, "og-image.jpg must start with JPEG SOI byte 0xFF");
  assert.equal(bytes[1], 0xd8, "og-image.jpg must start with JPEG SOI byte 0xD8");
  assert.equal(bytes[2], 0xff, "og-image.jpg must contain JPEG marker 0xFF");
});

test("manifest PNG icons exist with valid PNG headers and exact dimensions", () => {
  assert.deepEqual(readPngDimensions("public/icon-192.png"), { width: 192, height: 192 });
  assert.deepEqual(readPngDimensions("public/icon-512.png"), { width: 512, height: 512 });
});

test("crawler and manifest files exist and reference trendingnostr.com", () => {
  const robots = readRepoFile("public/robots.txt");
  assert.ok(robots.includes("Allow: /"));
  assert.ok(robots.includes("Disallow: /api/"));
  assert.ok(robots.includes("Sitemap: https://trendingnostr.com/sitemap.xml"));

  const sitemap = readRepoFile("public/sitemap.xml");
  assert.ok(sitemap.includes("<loc>https://trendingnostr.com/</loc>"));

  const manifest = JSON.parse(readRepoFile("public/site.webmanifest"));
  assert.equal(manifest.name, "Trending Nostr");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.theme_color, "#e6e9e1");
  const iconSrcs = manifest.icons.map((icon) => icon.src);
  assert.ok(iconSrcs.includes("/icon-192.png"));
  assert.ok(iconSrcs.includes("/icon-512.png"));
  assert.ok(iconSrcs.includes("/favicon.svg"));
});

test("vercel.json preserves functions, redirects legacy host non-API traffic, and sets SEO headers", () => {
  const config = JSON.parse(readRepoFile("vercel.json"));

  assert.equal(config.functions?.["api/inference.js"]?.maxDuration, 200);
  assert.equal(config.functions?.["api/trending.js"]?.maxDuration, 60);

  const hostRedirect = config.redirects?.find((r) =>
    r.has?.some((h) => h.type === "host" && h.value === "trendingnostr\\.vercel\\.app")
  );
  assert.ok(hostRedirect, "vercel.json must redirect trendingnostr.vercel.app");
  assert.equal(hostRedirect.destination, "https://trendingnostr.com/:path");
  assert.equal(hostRedirect.permanent, true);

  const matcher = pathToRegexp(hostRedirect.source);
  for (const path of ["/", "/robots.txt", "/og-image.jpg", "/foo/bar", "/apifoo"]) {
    assert.ok(matcher.exec(path), `Host redirect should match ${path}`);
  }
  for (const apiPath of ["/api", "/api/", "/api/trending", "/api/inference"]) {
    assert.equal(
      matcher.exec(apiPath),
      null,
      `Host redirect must NOT match ${apiPath}`
    );
  }

  const ogRedirect = config.redirects?.find((r) => r.source === "/og-image.png");
  assert.ok(ogRedirect, "vercel.json must redirect /og-image.png");
  assert.equal(ogRedirect.destination, "/og-image.jpg");
  assert.equal(ogRedirect.permanent, true);

  const apiHeaderRule = config.headers?.find((h) => h.source === "/api/:path*");
  assert.ok(
    apiHeaderRule?.headers?.some(
      (hdr) => hdr.key === "X-Robots-Tag" && hdr.value === "noindex, nofollow"
    ),
    "vercel.json must set X-Robots-Tag: noindex, nofollow on /api/:path*"
  );

  const manifestHeaderRule = config.headers?.find((h) => h.source === "/site.webmanifest");
  assert.ok(
    manifestHeaderRule?.headers?.some(
      (hdr) =>
        hdr.key === "Content-Type" &&
        hdr.value === "application/manifest+json; charset=utf-8"
    ),
    "vercel.json must set Content-Type on /site.webmanifest"
  );
});
