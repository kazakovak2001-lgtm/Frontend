#!/usr/bin/env node
/**
 * Release-age guard for package-lock.json.
 *
 * Replaces the 24-hour `minimumReleaseAge` guard that bunfig.toml applied to
 * Bun installs. npm 10 has no equivalent install-time option, so the guard is
 * enforced where versions actually enter the repository: any name@version that
 * a lockfile change adds must have been published at least MIN_RELEASE_AGE_MS
 * before this check runs. `npm ci` itself still installs exactly what the
 * lockfile pins, so reproducibility is unchanged.
 *
 * Fails closed: a version the registry does not list, or a registry error,
 * is a violation.
 *
 * Usage:
 *   node scripts/ci/check-lockfile-release-age.mjs --base <base-lock.json> --head <head-lock.json>
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

export const MIN_RELEASE_AGE_MS = 24 * 60 * 60 * 1000;

/** Packages that bypass the guard. Same exemptions bunfig.toml granted. */
export const RELEASE_AGE_EXCLUDES = Object.freeze([
  "@lovable.dev/vite-tanstack-config",
  "@lovable.dev/mcp-js",
  "@lovable.dev/vite-plugin-dev-server-bridge",
  "@lovable.dev/vite-plugin-hmr-gate",
]);

const REGISTRY = "https://registry.npmjs.org";

/** name@version pairs recorded in a parsed package-lock.json. */
export function lockedVersions(lock) {
  const result = new Map();
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (key === "" || !entry || entry.link === true) continue;
    if (typeof entry.version !== "string") continue;
    const idx = key.lastIndexOf("node_modules/");
    if (idx < 0) continue;
    const name = key.slice(idx + "node_modules/".length);
    result.set(`${name}@${entry.version}`, { name, version: entry.version });
  }
  return result;
}

/** Versions present in `head` that `base` did not already pin. */
export function newlyLockedVersions(baseLock, headLock) {
  const before = lockedVersions(baseLock);
  return [...lockedVersions(headLock).entries()]
    .filter(([id]) => !before.has(id))
    .map(([, v]) => v);
}

/**
 * Versions that fail the guard.
 * `publishTimes` maps name -> { version: ISO time } as the registry reports.
 */
export function findTooYoung(
  entries,
  publishTimes,
  nowMs,
  minAgeMs = MIN_RELEASE_AGE_MS,
  excludes = RELEASE_AGE_EXCLUDES,
) {
  const violations = [];
  for (const { name, version } of entries) {
    if (excludes.includes(name)) continue;
    const published = publishTimes?.[name]?.[version];
    if (typeof published !== "string") {
      violations.push({ name, version, reason: "publish time unknown" });
      continue;
    }
    const publishedMs = Date.parse(published);
    if (Number.isNaN(publishedMs)) {
      violations.push({ name, version, reason: "publish time unparseable" });
      continue;
    }
    const ageMs = nowMs - publishedMs;
    if (ageMs < minAgeMs) {
      violations.push({
        name,
        version,
        reason: `published ${Math.round(ageMs / 3600000)} h ago`,
      });
    }
  }
  return violations;
}

/** Publish times from the public registry packument. Throws on any failure. */
export async function fetchPublishTimes(name, fetchImpl = fetch) {
  const encoded = name.startsWith("@")
    ? `@${encodeURIComponent(name.slice(1))}`
    : encodeURIComponent(name);
  const response = await fetchImpl(`${REGISTRY}/${encoded}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`registry returned ${response.status} for ${name}`);
  }
  const body = await response.json();
  return { [name]: body.time ?? {} };
}

async function main(argv) {
  const args = new Map();
  for (let i = 0; i < argv.length; i += 2) args.set(argv[i], argv[i + 1]);
  const basePath = args.get("--base");
  const headPath = args.get("--head");
  if (!headPath) {
    console.error(
      "usage: check-lockfile-release-age.mjs --base <base.json> --head <head.json>",
    );
    return 2;
  }
  const head = JSON.parse(await readFile(headPath, "utf8"));
  const base = basePath
    ? JSON.parse(await readFile(basePath, "utf8"))
    : { packages: {} };
  const added = newlyLockedVersions(base, head);
  if (added.length === 0) {
    console.log(
      "Release-age guard: no new name@version entries in the lockfile.",
    );
    return 0;
  }
  const names = [
    ...new Set(
      added.map((e) => e.name).filter((n) => !RELEASE_AGE_EXCLUDES.includes(n)),
    ),
  ];
  const publishTimes = {};
  try {
    for (const name of names)
      Object.assign(publishTimes, await fetchPublishTimes(name));
  } catch (error) {
    console.error(`Release-age guard failed closed: ${error.message}`);
    return 1;
  }
  const violations = findTooYoung(added, publishTimes, Date.now());
  if (violations.length > 0) {
    console.error(
      `Release-age guard: ${violations.length} new version(s) fail the 24 h rule:`,
    );
    for (const v of violations)
      console.error(`  ${v.name}@${v.version}: ${v.reason}`);
    return 1;
  }
  console.log(
    `Release-age guard: ${added.length} new version(s), all published at least 24 h ago.`,
  );
  return 0;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
