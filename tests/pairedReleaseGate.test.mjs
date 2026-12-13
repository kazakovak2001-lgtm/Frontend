import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const realScript = path.resolve(
  here,
  "../scripts/integration/verify-paired-repositories.mjs",
);
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function commit(cwd, files, message) {
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(cwd, file);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  git(cwd, "add", "-A");
  execFileSync(
    "git",
    [
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-q",
      "-m",
      message,
    ],
    { cwd },
  );
  return git(cwd, "rev-parse", "HEAD");
}

function initRepo(dir, origin) {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  git(dir, "remote", "add", "origin", origin);
}

const FRONTEND_ORIGIN = "https://github.com/example-owner/Frontend.git";
const BACKEND_ORIGIN = "https://github.com/example-owner/RobloxAIStudio2.git";
const CONTRACT_FRONTEND = {
  "src/services/backendApi.ts": "// rest\n",
  "src/services/realtime.ts": "// realtime\n",
};
const CONTRACT_BACKEND = {
  "server/src/contracts/integration/api.ts": "// api\n",
  "server/src/contracts/integration/events.ts": "// events\n",
};

// Builds two repositories. Product commits come first, then the pin commits that
// name them, then administrative commits on top. Returns the pinned and HEAD SHAs.
function buildFixture({ adminOnTop = true, descendantCandidate = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "paired-gate-"));
  temps.push(root);
  const frontend = path.join(root, "Frontend");
  const backend = path.join(root, "RobloxAIStudio2");
  initRepo(frontend, FRONTEND_ORIGIN);
  initRepo(backend, BACKEND_ORIGIN);

  const frontendProduct = commit(
    frontend,
    {
      ...CONTRACT_FRONTEND,
      "scripts/integration/verify-paired-repositories.mjs": readFileSync(
        realScript,
        "utf8",
      ),
    },
    "product frontend",
  );
  const backendProduct = commit(backend, CONTRACT_BACKEND, "product backend");

  const backendPinCommit = commit(
    backend,
    {
      "config/cutover/release-baseline.inventory.json": JSON.stringify(
        {
          runtimePair: {
            backend: { commit: backendProduct },
            frontend: { runtimeCommit: frontendProduct },
          },
        },
        null,
        2,
      ),
    },
    "pin backend inventory",
  );
  const manifest = {
    schemaVersion: 2,
    delivery: "MAR-004",
    frontend: {
      repository: "example-owner/Frontend",
      runtimeSha: frontendProduct,
      candidateBranch: "main",
    },
    backend: {
      repository: "example-owner/RobloxAIStudio2",
      releaseBranch: "release/x",
      runtimeSha: backendProduct,
      candidateBranch: "release/x",
      candidateSha: descendantCandidate ? backendPinCommit : backendProduct,
    },
    contract: {
      backendPaths: Object.keys(CONTRACT_BACKEND),
      requiredTransports: ["https", "socket.io"],
      authentication: "credentialed-rbac",
      restClient: "src/services/backendApi.ts",
      realtimeClient: "src/services/realtime.ts",
    },
  };
  commit(
    frontend,
    {
      "config/integration/paired-release.json": JSON.stringify(
        manifest,
        null,
        2,
      ),
    },
    "pin frontend manifest",
  );

  if (adminOnTop) {
    commit(frontend, { "ADMIN.md": "admin\n" }, "admin frontend");
    commit(backend, { "ADMIN.md": "admin\n" }, "admin backend");
  }
  return {
    root,
    frontend,
    backend,
    frontendProduct,
    backendProduct,
    backendPinCommit,
  };
}

function runGate(fx, env = {}) {
  const result = spawnSync(
    "node",
    [
      path.join(
        fx.frontend,
        "scripts/integration/verify-paired-repositories.mjs",
      ),
    ],
    {
      cwd: fx.frontend,
      encoding: "utf8",
      env: { ...process.env, INTEGRATION_BACKEND_DIR: fx.backend, ...env },
    },
  );
  return {
    ok: result.status === 0,
    output: `${result.stdout}${result.stderr}`,
  };
}

test("passes when pins are ancestors of HEAD and both trees are clean", () => {
  const fx = buildFixture();
  const r = runGate(fx);
  assert.equal(r.ok, true, r.output);
  assert.match(r.output, /"status": "verified"/);
  assert.match(r.output, new RegExp(fx.frontendProduct));
});

test("passes when the caller expectation equals the pin, even though HEAD differs", () => {
  const fx = buildFixture();
  const r = runGate(fx, {
    INTEGRATION_FRONTEND_SHA: fx.frontendProduct,
    INTEGRATION_BACKEND_SHA: fx.backendProduct,
  });
  assert.equal(r.ok, true, r.output);
});

test("fails when a caller expectation differs from the manifest pin", () => {
  const fx = buildFixture();
  const head = git(fx.frontend, "rev-parse", "HEAD");
  const r = runGate(fx, { INTEGRATION_FRONTEND_SHA: head });
  assert.equal(r.ok, false);
  assert.match(r.output, /does not match the manifest pin/);
});

test("fails when the frontend checkout is dirty", () => {
  const fx = buildFixture();
  writeFileSync(path.join(fx.frontend, "untracked.txt"), "x\n");
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /Frontend checkout is not clean/);
});

test("fails when the backend checkout is dirty", () => {
  const fx = buildFixture();
  writeFileSync(path.join(fx.backend, "untracked.txt"), "x\n");
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /Backend checkout is not clean/);
});

test("fails when a pinned commit is not an ancestor of HEAD", () => {
  const fx = buildFixture();
  git(fx.frontend, "checkout", "-q", "-b", "side", fx.frontendProduct);
  const sideSha = commit(fx.frontend, { "side.txt": "side\n" }, "side commit");
  git(fx.frontend, "checkout", "-q", "main");
  const manifestPath = "config/integration/paired-release.json";
  const manifest = JSON.parse(
    readFileSync(path.join(fx.frontend, manifestPath), "utf8"),
  );
  manifest.frontend.runtimeSha = sideSha;
  commit(
    fx.frontend,
    { [manifestPath]: JSON.stringify(manifest, null, 2) },
    "repin frontend to side",
  );
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /is not an ancestor of HEAD/);
});

test("fails when a pinned commit does not exist in the checkout", () => {
  const fx = buildFixture();
  const manifestPath = "config/integration/paired-release.json";
  const manifest = JSON.parse(
    readFileSync(path.join(fx.frontend, manifestPath), "utf8"),
  );
  manifest.frontend.runtimeSha = "1".repeat(40);
  commit(
    fx.frontend,
    { [manifestPath]: JSON.stringify(manifest, null, 2) },
    "repin to missing commit",
  );
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /pinned commit does not exist/);
});

test("fails when the backend inventory pins a different frontend commit", () => {
  const fx = buildFixture();
  const inventoryPath = "config/cutover/release-baseline.inventory.json";
  const inventory = JSON.parse(
    readFileSync(path.join(fx.backend, inventoryPath), "utf8"),
  );
  inventory.runtimePair.frontend.runtimeCommit = "2".repeat(40);
  commit(
    fx.backend,
    { [inventoryPath]: JSON.stringify(inventory, null, 2) },
    "drift inventory",
  );
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /Backend inventory pins frontend/);
});

test("passes without admin commits when HEAD equals the pins", () => {
  const fx = buildFixture({ adminOnTop: false });
  const r = runGate(fx);
  assert.equal(r.ok, true, r.output);
});

test("passes when the candidate is a descendant of the runtime commit named by the inventory", () => {
  const fx = buildFixture({ descendantCandidate: true });
  const r = runGate(fx, { INTEGRATION_BACKEND_SHA: fx.backendPinCommit });
  assert.equal(r.ok, true, r.output);
  assert.match(r.output, /"status": "verified"/);
});

test("fails when the inventory names a commit other than the manifest runtime commit", () => {
  const fx = buildFixture({ descendantCandidate: true });
  const manifestPath = path.join(
    fx.frontend,
    "config/integration/paired-release.json",
  );
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.backend.runtimeSha = fx.backendPinCommit;
  commit(
    fx.frontend,
    {
      "config/integration/paired-release.json": JSON.stringify(
        manifest,
        null,
        2,
      ),
    },
    "repoint runtime",
  );
  const r = runGate(fx);
  assert.equal(r.ok, false);
  assert.match(r.output, /Backend inventory pins/);
});
