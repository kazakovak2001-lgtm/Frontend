import { execFileSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const manifestPath = resolve(
  frontendRoot,
  "config/integration/paired-release.json",
);
const backendRoot = resolve(
  process.env.INTEGRATION_BACKEND_DIR ??
    resolve(frontendRoot, "../RobloxAIStudio2"),
);

function fail(message) {
  throw new Error(`[INTEGRATION-1A] ${message}`);
}

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function assertSha(value, name) {
  if (!/^[0-9a-f]{40}$/i.test(value ?? "")) {
    fail(`${name} must be an exact 40-character commit SHA`);
  }
}

function normalizeRepository(value) {
  return value
    .trim()
    .replace(/^git@github\.com:/, "")
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\.git$/, "")
    .replace(/\/$/, "");
}

function assertExactArray(actual, expected, name) {
  if (
    !Array.isArray(actual) ||
    actual.length !== expected.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    fail(`${name} must equal ${JSON.stringify(expected)}`);
  }
}

async function assertFile(path, label) {
  try {
    await access(path);
  } catch {
    fail(`${label} is missing: ${path}`);
  }
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const isLegacyIntegrationManifest =
  manifest.schemaVersion === 1 && manifest.delivery === "INTEGRATION-1A";
const isCanonicalMar004Manifest =
  manifest.schemaVersion === 2 && manifest.delivery === "MAR-004";
if (!isLegacyIntegrationManifest && !isCanonicalMar004Manifest) {
  fail("paired-release manifest identity is invalid");
}
if (isCanonicalMar004Manifest) {
  assertSha(manifest.frontend?.runtimeSha, "manifest.frontend.runtimeSha");
  assertSha(manifest.backend?.runtimeSha, "manifest.backend.runtimeSha");
  assertSha(manifest.backend?.candidateSha, "manifest.backend.candidateSha");
}

assertExactArray(
  manifest.contract?.requiredTransports,
  ["https", "socket.io"],
  "contract.requiredTransports",
);
if (manifest.contract?.authentication !== "credentialed-rbac") {
  fail("contract.authentication must equal credentialed-rbac");
}

await assertFile(resolve(frontendRoot, ".git"), "Frontend checkout");
await assertFile(resolve(backendRoot, ".git"), "Backend checkout");

const pinnedFrontendSha = manifest.frontend?.runtimeSha;
const pinnedBackendSha = manifest.backend?.candidateSha;
assertSha(pinnedFrontendSha, "manifest.frontend.runtimeSha");
assertSha(pinnedBackendSha, "manifest.backend.candidateSha");

// Optional caller expectations. They must equal the manifest pins. They are
// never compared with HEAD, because committing a pin change creates a new HEAD.
for (const [name, expected, pinned] of [
  [
    "INTEGRATION_FRONTEND_SHA",
    process.env.INTEGRATION_FRONTEND_SHA,
    pinnedFrontendSha,
  ],
  [
    "INTEGRATION_BACKEND_SHA",
    process.env.INTEGRATION_BACKEND_SHA,
    pinnedBackendSha,
  ],
]) {
  if (expected === undefined || expected === "") continue;
  assertSha(expected, name);
  if (expected !== pinned) {
    fail(
      `${name} does not match the manifest pin: expected ${pinned}, received ${expected}`,
    );
  }
}

// The pinned product commit must exist in its checkout and be an ancestor of
// the current HEAD. HEAD may be a later administrative commit on top of it.
function assertPinnedAncestor(root, sha, label) {
  try {
    git(root, "cat-file", "-e", `${sha}^{commit}`);
  } catch {
    fail(`${label} pinned commit does not exist: ${sha}`);
  }
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], {
      cwd: root,
      stdio: "pipe",
    });
  } catch {
    fail(`${label} pinned commit ${sha} is not an ancestor of HEAD`);
  }
}
assertPinnedAncestor(frontendRoot, pinnedFrontendSha, "Frontend");
assertPinnedAncestor(backendRoot, pinnedBackendSha, "Backend");
// The backend release inventory names the runtime commit; the checked-out
// candidate may be a later administrative commit that contains it.
const pinnedBackendRuntimeSha = isCanonicalMar004Manifest
  ? manifest.backend.runtimeSha
  : pinnedBackendSha;
assertPinnedAncestor(backendRoot, pinnedBackendRuntimeSha, "Backend runtime");
try {
  execFileSync(
    "git",
    ["merge-base", "--is-ancestor", pinnedBackendRuntimeSha, pinnedBackendSha],
    { cwd: backendRoot, stdio: "pipe" },
  );
} catch {
  fail(
    `Backend runtime commit ${pinnedBackendRuntimeSha} is not an ancestor of candidate ${pinnedBackendSha}`,
  );
}

// Optional exact backend commit used for clean-clone checkouts. It must be a
// later commit than the pin (the pin cannot be named by its own inventory).
const backendCheckoutSha = manifest.backend?.checkoutSha;
if (backendCheckoutSha !== undefined) {
  assertSha(backendCheckoutSha, "manifest.backend.checkoutSha");
  try {
    git(backendRoot, "cat-file", "-e", `${backendCheckoutSha}^{commit}`);
    execFileSync(
      "git",
      ["merge-base", "--is-ancestor", pinnedBackendSha, backendCheckoutSha],
      { cwd: backendRoot, stdio: "pipe" },
    );
  } catch {
    fail(
      `Backend checkout commit ${backendCheckoutSha} must exist and descend from the pin ${pinnedBackendSha}`,
    );
  }
}

const actualFrontendSha = git(frontendRoot, "rev-parse", "HEAD");
const actualBackendSha = git(backendRoot, "rev-parse", "HEAD");

// Cross-repository compatibility: the Backend release inventory must pin the
// same runtime pair as this manifest.
if (isCanonicalMar004Manifest) {
  const backendInventory = JSON.parse(
    await readFile(
      resolve(backendRoot, "config/cutover/release-baseline.inventory.json"),
      "utf8",
    ),
  );
  if (
    backendInventory.runtimePair?.backend?.commit !== pinnedBackendRuntimeSha
  ) {
    fail(
      `Backend inventory pins ${backendInventory.runtimePair?.backend?.commit}, manifest runtime pins ${pinnedBackendRuntimeSha}`,
    );
  }
  if (
    backendInventory.runtimePair?.frontend?.runtimeCommit !== pinnedFrontendSha
  ) {
    fail(
      `Backend inventory pins frontend ${backendInventory.runtimePair?.frontend?.runtimeCommit}, manifest pins ${pinnedFrontendSha}`,
    );
  }
}

const actualFrontendRepository = normalizeRepository(
  git(frontendRoot, "remote", "get-url", "origin"),
);
const actualBackendRepository = normalizeRepository(
  git(backendRoot, "remote", "get-url", "origin"),
);
const expectedFrontendRepository = normalizeRepository(
  manifest.frontend?.repository ?? "",
);
const expectedBackendRepository = normalizeRepository(
  manifest.backend?.repository ?? "",
);
if (actualFrontendRepository !== expectedFrontendRepository) {
  fail(
    `Frontend repository mismatch: expected ${expectedFrontendRepository}, received ${actualFrontendRepository}`,
  );
}
if (actualBackendRepository !== expectedBackendRepository) {
  fail(
    `Backend repository mismatch: expected ${expectedBackendRepository}, received ${actualBackendRepository}`,
  );
}

for (const [label, root] of [
  ["Frontend", frontendRoot],
  ["Backend", backendRoot],
]) {
  const status = git(root, "status", "--porcelain");
  if (status) fail(`${label} checkout is not clean`);
}

for (const path of manifest.contract.backendPaths ?? []) {
  await assertFile(resolve(backendRoot, path), `Backend contract ${path}`);
}
for (const path of [
  manifest.contract.restClient,
  manifest.contract.realtimeClient,
]) {
  await assertFile(
    resolve(frontendRoot, path),
    `Frontend runtime client ${path}`,
  );
}

console.log(
  JSON.stringify(
    {
      delivery: manifest.delivery,
      frontend: {
        repository: expectedFrontendRepository,
        pinnedSha: pinnedFrontendSha,
        headSha: actualFrontendSha,
      },
      backend: {
        repository: expectedBackendRepository,
        pinnedSha: pinnedBackendSha,
        headSha: actualBackendSha,
      },
      pinRule: "pinned commit exists and is an ancestor of HEAD",
      transports: manifest.contract.requiredTransports,
      authentication: manifest.contract.authentication,
      status: "verified",
    },
    null,
    2,
  ),
);
