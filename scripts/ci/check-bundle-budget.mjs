import { gzipSync } from "node:zlib";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const configPath = path.resolve(
  root,
  process.env.BUNDLE_BUDGET_CONFIG ?? "config/bundle-budget.json",
);

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolutePath)));
    } else if (entry.isFile()) {
      files.push(absolutePath);
    }
  }

  return files;
}

function ensurePositiveInteger(value, field) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${field} must be a positive integer`);
  }
}

function createViolation(metric, actual, budget) {
  return {
    metric,
    actual,
    budget,
    overBy: actual - budget,
  };
}

async function main() {
  const config = await readJson(configPath);
  if (config.schemaVersion !== 1) {
    throw new Error(
      `Unsupported bundle budget schema: ${config.schemaVersion}`,
    );
  }

  const assetsRoot = path.resolve(root, config.assetsRoot);
  const evidencePath = path.resolve(root, config.evidencePath);
  const budgets = config.budgets ?? {};

  for (const field of [
    "maxClientAssetBytes",
    "maxClientJsBytes",
    "maxClientJsGzipBytes",
    "maxClientJsChunkBytes",
    "maxClientJsChunkGzipBytes",
    "maxClientCssBytes",
  ]) {
    ensurePositiveInteger(budgets[field], `budgets.${field}`);
  }

  const assetsStat = await stat(assetsRoot).catch(() => null);
  if (!assetsStat?.isDirectory()) {
    throw new Error(
      `Bundle assets directory does not exist: ${path.relative(root, assetsRoot)}`,
    );
  }

  const absoluteFiles = await collectFiles(assetsRoot);
  const files = await Promise.all(
    absoluteFiles.map(async (absolutePath) => {
      const data = await readFile(absolutePath);
      const relativePath = path
        .relative(root, absolutePath)
        .replaceAll("\\", "/");
      const extension = path.extname(absolutePath).toLowerCase();
      return {
        path: relativePath,
        extension,
        bytes: data.byteLength,
        gzipBytes:
          extension === ".js" ? gzipSync(data, { level: 9 }).byteLength : null,
      };
    }),
  );

  files.sort(
    (left, right) =>
      right.bytes - left.bytes || left.path.localeCompare(right.path),
  );
  // Lazy chunks (e.g. the Claude Code terminal with xterm.js) are measured
  // against their own ceilings and are NOT counted in the global metrics, so
  // they cannot loosen the limits that protect the main application bundle.
  const lazyRules = Object.entries(config.lazyChunks ?? {}).map(
    ([name, rule]) => {
      if (typeof rule.match !== "string" || rule.match.length < 8) {
        throw new Error(`lazyChunks.${name}.match must be a specific prefix`);
      }
      for (const field of ["maxJsBytes", "maxJsGzipBytes", "maxCssBytes"]) {
        ensurePositiveInteger(rule[field], `lazyChunks.${name}.${field}`);
      }
      return { name, ...rule };
    },
  );
  const lazyRuleOf = (file) =>
    lazyRules.find((rule) =>
      path.posix.basename(file.path).startsWith(rule.match),
    );
  const countedFiles = files.filter((file) => !lazyRuleOf(file));
  const jsFiles = countedFiles.filter((file) => file.extension === ".js");
  const cssFiles = countedFiles.filter((file) => file.extension === ".css");
  const lazyMetrics = lazyRules.map((rule) => {
    const own = files.filter((file) => lazyRuleOf(file) === rule);
    const ownJs = own.filter((file) => file.extension === ".js");
    const ownCss = own.filter((file) => file.extension === ".css");
    return {
      name: rule.name,
      match: rule.match,
      jsBytes: ownJs.reduce((sum, file) => sum + file.bytes, 0),
      jsGzipBytes: ownJs.reduce((sum, file) => sum + (file.gzipBytes ?? 0), 0),
      cssBytes: ownCss.reduce((sum, file) => sum + file.bytes, 0),
      files: own.map((file) => file.path),
      budgets: {
        jsBytes: rule.maxJsBytes,
        jsGzipBytes: rule.maxJsGzipBytes,
        cssBytes: rule.maxCssBytes,
      },
    };
  });

  if (jsFiles.length === 0) {
    throw new Error(
      `No client JavaScript assets found in ${config.assetsRoot}`,
    );
  }

  const largestJsChunk = jsFiles[0];
  const metrics = {
    clientAssetBytes: countedFiles.reduce((sum, file) => sum + file.bytes, 0),
    clientJsBytes: jsFiles.reduce((sum, file) => sum + file.bytes, 0),
    clientJsGzipBytes: jsFiles.reduce(
      (sum, file) => sum + (file.gzipBytes ?? 0),
      0,
    ),
    largestClientJsChunkBytes: largestJsChunk.bytes,
    largestClientJsChunkGzipBytes: largestJsChunk.gzipBytes ?? 0,
    clientCssBytes: cssFiles.reduce((sum, file) => sum + file.bytes, 0),
    clientAssetCount: countedFiles.length,
    clientJsChunkCount: jsFiles.length,
    clientCssAssetCount: cssFiles.length,
  };

  const checks = [
    ["clientAssetBytes", metrics.clientAssetBytes, budgets.maxClientAssetBytes],
    ["clientJsBytes", metrics.clientJsBytes, budgets.maxClientJsBytes],
    [
      "clientJsGzipBytes",
      metrics.clientJsGzipBytes,
      budgets.maxClientJsGzipBytes,
    ],
    [
      "largestClientJsChunkBytes",
      metrics.largestClientJsChunkBytes,
      budgets.maxClientJsChunkBytes,
    ],
    [
      "largestClientJsChunkGzipBytes",
      metrics.largestClientJsChunkGzipBytes,
      budgets.maxClientJsChunkGzipBytes,
    ],
    ["clientCssBytes", metrics.clientCssBytes, budgets.maxClientCssBytes],
  ];
  for (const lazy of lazyMetrics) {
    checks.push(
      [`lazy.${lazy.name}.jsBytes`, lazy.jsBytes, lazy.budgets.jsBytes],
      [
        `lazy.${lazy.name}.jsGzipBytes`,
        lazy.jsGzipBytes,
        lazy.budgets.jsGzipBytes,
      ],
      [`lazy.${lazy.name}.cssBytes`, lazy.cssBytes, lazy.budgets.cssBytes],
    );
  }
  const violations = checks
    .filter(([, actual, budget]) => actual > budget)
    .map(([metric, actual, budget]) => createViolation(metric, actual, budget));

  const evidence = {
    schemaVersion: 1,
    status: violations.length === 0 ? "passed" : "failed",
    generatedAt: new Date().toISOString(),
    commitSha: process.env.GITHUB_SHA ?? null,
    configPath: path.relative(root, configPath).replaceAll("\\", "/"),
    assetsRoot: config.assetsRoot,
    budgets,
    baseline: config.baseline ?? null,
    metrics,
    lazyChunks: lazyMetrics,
    largestClientJsChunks: jsFiles.slice(0, 10),
    violations,
  };

  await mkdir(path.dirname(evidencePath), { recursive: true });
  await writeFile(
    evidencePath,
    `${JSON.stringify(evidence, null, 2)}\n`,
    "utf8",
  );

  console.log("Frontend bundle budget");
  console.log(
    `  assets: ${metrics.clientAssetBytes} / ${budgets.maxClientAssetBytes}`,
  );
  console.log(
    `  JS raw: ${metrics.clientJsBytes} / ${budgets.maxClientJsBytes}`,
  );
  console.log(
    `  JS gzip: ${metrics.clientJsGzipBytes} / ${budgets.maxClientJsGzipBytes}`,
  );
  console.log(
    `  largest JS: ${metrics.largestClientJsChunkBytes} / ${budgets.maxClientJsChunkBytes} (${largestJsChunk.path})`,
  );
  console.log(
    `  largest JS gzip: ${metrics.largestClientJsChunkGzipBytes} / ${budgets.maxClientJsChunkGzipBytes}`,
  );
  console.log(
    `  CSS: ${metrics.clientCssBytes} / ${budgets.maxClientCssBytes}`,
  );
  for (const lazy of lazyMetrics) {
    console.log(
      `  lazy ${lazy.name}: JS ${lazy.jsBytes} / ${lazy.budgets.jsBytes}, gzip ${lazy.jsGzipBytes} / ${lazy.budgets.jsGzipBytes}, CSS ${lazy.cssBytes} / ${lazy.budgets.cssBytes}`,
    );
  }
  console.log(`  evidence: ${config.evidencePath}`);

  if (violations.length > 0) {
    for (const violation of violations) {
      console.error(
        `Bundle budget exceeded: ${violation.metric}=${violation.actual}, budget=${violation.budget}, overBy=${violation.overBy}`,
      );
    }
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});
