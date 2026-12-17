import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function text(path) {
  return readFile(new URL(path, root), "utf8");
}

test("public routes contain required MRSM selection and privacy copy", async () => {
  const home = await text("index.html");
  const report = await text("report.html");
  assert.match(home, /Which MRSM are you reporting/i);
  assert.match(report, /name="institutionSlug"/);
  assert.match(report, /credential is kept private/i);
  assert.match(report, /full name and role are published/i);
});

test("protected pages are noindex and service worker skips private routes", async () => {
  const staff = await text("staff/index.html");
  const admin = await text("admin/index.html");
  const worker = await text("sw.js");
  assert.match(staff, /noindex, nofollow/i);
  assert.match(admin, /noindex, nofollow/i);
  assert.match(worker, /pathname\.startsWith\("\/staff"\)/);
  assert.match(worker, /pathname\.startsWith\("\/admin"\)/);
});

test("deployment rewrites institution routes and secures crawler policy", async () => {
  const vercel = JSON.parse(await text("vercel.json"));
  const sources = vercel.rewrites.map((rule) => rule.source);
  assert.ok(sources.includes("/:institution"));
  assert.ok(sources.includes("/:institution/complaints"));
  assert.ok(sources.includes("/:institution/report"));
  const robots = await text("robots.txt");
  assert.match(robots, /Disallow: \/staff\//);
  assert.match(robots, /Disallow: \/admin\//);
});

test("public app has no complaint deletion control or API call", async () => {
  const combined = await Promise.all([
    text("assets/public.js"),
    text("assets/staff.js"),
    text("assets/admin.js"),
  ]);
  const source = combined.join("\n");
  assert.doesNotMatch(source, /method:\s*["']DELETE["']/);
  assert.doesNotMatch(source, /delete complaint/i);
});

test("PWA manifest uses production identity and MRSM Online branding", async () => {
  const manifest = JSON.parse(await text("manifest.webmanifest"));
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.short_name, "MRSM Online");
  assert.deepEqual(
    manifest.icons.map((icon) => icon.sizes),
    ["192x192", "512x512"],
  );
});

test("Bahasa Melayu is the default and official MRSM branding is referenced", async () => {
  const language = await text("assets/i18n.js");
  const home = await text("index.html");
  assert.match(language, /language = "ms"/);
  assert.match(language, /Bahasa Melayu/);
  assert.match(home, /icons\/mrsm-logo\.png/);
  assert.match(
    home,
    /https:\/\/www\.mara\.gov\.my\/bm\/pendidikan\/mrsm\/program-sistem-pendidikan-mrsm\//,
  );
});
