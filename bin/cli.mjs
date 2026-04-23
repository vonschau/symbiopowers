#!/usr/bin/env node

import { checkbox, confirm } from "@inquirer/prompts";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, readdirSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import {
  writeVersionMarkerFromClone,
  createEmptyManifest,
  writeInstalledFilesManifest,
  runGitignorePreflight,
  backupBeforeReplace,
  loadManifest,
  removeFilesCreated,
  removeJsonKeys,
  restoreBackups,
  removeGitignoreBlock,
  resolveNonInteractivePlatforms,
  installBootstrapHook,
  uninstallBootstrapHook,
} from "./lib/installer.mjs";
import { diagnoseEnvironment } from "./lib/doctor.mjs";
import { rmSync, existsSync as fsExists } from "node:fs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, "..");
const TARGET = process.cwd();
const REPO_URL = "https://github.com/SYMBIO/symbiopowers.git";

// ─── Colors ──────────────────────────────────────────────────────────────────

const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const green = (s) => `\x1b[32m${s}\x1b[0m`;
const cyan = (s) => `\x1b[36m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const red = (s) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s) => `\x1b[33m${s}\x1b[0m`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

function writeJson(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
}

function clonePlugin(dest) {
  if (existsSync(dest)) {
    console.log(dim(`  Plugin already exists at ${dest}, pulling latest...`));
    execSync(`git -C "${dest}" pull --ff-only 2>/dev/null || true`, { stdio: "inherit" });
  } else {
    console.log(dim(`  Cloning symbiopowers into ${dest}...`));
    execSync(`git clone --depth 1 "${REPO_URL}" "${dest}"`, { stdio: "inherit" });
  }
}

function isGitRepo() {
  try {
    execSync("git rev-parse --git-dir", { stdio: "ignore", cwd: TARGET });
    return true;
  } catch {
    return false;
  }
}

// ─── Platform installers ─────────────────────────────────────────────────────

// Shared plugin clone — one copy for all platforms
const PLUGIN_DIR = "plugins/symbiopowers";
const PLUGIN_HOOKS = `./${PLUGIN_DIR}/hooks`;
const LEGACY_HOOK_MARKER = "plugins/symbiopowers/hooks";

function ensurePluginClone() {
  const dest = join(TARGET, PLUGIN_DIR);
  ensureDir(join(TARGET, "plugins"));
  clonePlugin(dest);
  return dest;
}

// Remove hook entries that the old installer wrote (commands containing
// "plugins/symbiopowers/hooks"). Returns the cleaned hooks object, or null
// if nothing is left.
function stripLegacyHooks(hooksObj) {
  const cleaned = {};
  for (const [event, blocks] of Object.entries(hooksObj)) {
    if (!Array.isArray(blocks)) {
      cleaned[event] = blocks;
      continue;
    }
    const filteredBlocks = blocks
      .map((block) => {
        if (!block?.hooks || !Array.isArray(block.hooks)) return block;
        const filteredHooks = block.hooks.filter(
          (h) => !(typeof h?.command === "string" && h.command.includes(LEGACY_HOOK_MARKER)),
        );
        return { ...block, hooks: filteredHooks };
      })
      .filter((block) => !block?.hooks || block.hooks.length > 0);
    if (filteredBlocks.length > 0) cleaned[event] = filteredBlocks;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

const platforms = {
  "claude-code": {
    name: "Claude Code",
    description: "registers plugin marketplace — skills, agents and hooks auto-load",
    install({ manifest }) {
      console.log(green("  Installing for Claude Code..."));

      const pluginDir = ensurePluginClone(); // absolute path
      if (!manifest.filesCreated.includes("plugins/symbiopowers")) {
        manifest.filesCreated.push("plugins/symbiopowers");
      }

      const claudeDir = join(TARGET, ".claude");
      ensureDir(claudeDir);

      // ── Clean up legacy hooks from .claude/settings.json ────────────────────
      // Old installer versions wrote duplicate hooks here. Once the plugin is
      // registered below, its own hooks (defined at plugin root settings.json
      // using $CLAUDE_PLUGIN_ROOT) fire automatically, so duplicates would run
      // each hook twice. Strip just our hook entries, preserve everything else.
      const settingsPath = join(claudeDir, "settings.json");
      if (existsSync(settingsPath)) {
        try {
          const existing = JSON.parse(readFileSync(settingsPath, "utf-8"));
          if (existing.hooks) {
            const stripped = stripLegacyHooks(existing.hooks);
            if (stripped === null) {
              delete existing.hooks;
            } else {
              existing.hooks = stripped;
            }
          }
          // Only write/keep settings.json if it has meaningful content left
          if (Object.keys(existing).length > 0) {
            writeJson(settingsPath, existing);
          }
        } catch {
          // Malformed settings.json — leave it alone
        }
      }

      // ── Register plugin marketplace in .claude/settings.local.json ──────────
      // settings.local.json is per-user (gitignored by Claude Code convention),
      // which is right for an absolute path pointing at a locally-cloned plugin.
      const localSettingsPath = join(claudeDir, "settings.local.json");
      const localSettings = existsSync(localSettingsPath)
        ? JSON.parse(readFileSync(localSettingsPath, "utf-8"))
        : {};

      localSettings.extraKnownMarketplaces = localSettings.extraKnownMarketplaces || {};
      localSettings.extraKnownMarketplaces["symbiopowers-marketplace"] = {
        source: {
          source: "directory",
          path: pluginDir,
        },
      };

      localSettings.enabledPlugins = localSettings.enabledPlugins || {};
      localSettings.enabledPlugins["symbiopowers@symbiopowers-marketplace"] = true;

      writeJson(localSettingsPath, localSettings);

      // Record every key we touched so uninstall can reverse it precisely.
      manifest.jsonKeysWritten.push({
        file: ".claude/settings.local.json",
        path: "extraKnownMarketplaces.symbiopowers-marketplace",
      });
      manifest.jsonKeysWritten.push({
        file: ".claude/settings.local.json",
        path: "enabledPlugins.symbiopowers@symbiopowers-marketplace",
      });

      console.log(green("  Registered plugin in .claude/settings.local.json"));
      console.log(dim("  Skills, agents and hooks will auto-load on next session"));
    },
  },

  cursor: {
    name: "Cursor",
    description: "Plugin symlink into ~/.cursor/plugins/local/",
    install({ manifest }) {
      console.log(green("  Installing for Cursor..."));

      const pluginDir = ensurePluginClone(); // absolute path
      if (!manifest.filesCreated.includes("plugins/symbiopowers")) {
        manifest.filesCreated.push("plugins/symbiopowers");
      }

      // Cursor only scans ~/.cursor/plugins/local/ and ~/.cursor/plugins/cache/
      // for installable plugins — a project-local .cursor/plugins/ is NOT a
      // discovery path (see https://cursor.com/docs/plugins).
      const cursorLocalDir = join(homedir(), ".cursor", "plugins", "local");
      ensureDir(cursorLocalDir);

      const symlinkPath = join(cursorLocalDir, "symbiopowers");

      // Clean up stale entry (dangling symlink or foreign dir) before linking.
      let existing = null;
      try {
        existing = lstatSync(symlinkPath);
      } catch {
        // Does not exist — nothing to clean.
      }
      if (existing?.isSymbolicLink()) {
        if (!existsSync(symlinkPath)) {
          // Dangling symlink — safe to replace.
          try {
            rmSync(symlinkPath);
            existing = null;
          } catch {
            // leave it; symlinkSync will error below and we log a hint
          }
        }
      }

      if (!existing) {
        try {
          symlinkSync(pluginDir, symlinkPath);
          console.log(green(`  Created ${symlinkPath} → ${pluginDir}`));
          manifest.externalFilesCreated.push(symlinkPath);
        } catch (err) {
          // On Windows without Developer Mode, symlinkSync may fail.
          // Fall back to cloning a standalone copy into the user-level dir.
          try {
            clonePlugin(symlinkPath);
            console.log(green(`  Plugin cloned to ${symlinkPath}`));
            manifest.externalFilesCreated.push(symlinkPath);
          } catch {
            console.log(yellow(`  Could not create ${symlinkPath}: ${err.message}`));
            console.log(dim(`  Manually link: ln -s "${pluginDir}" "${symlinkPath}"`));
          }
        }
      } else {
        console.log(dim(`  ${symlinkPath} already exists`));
      }

      // ── Clean up legacy project-local .cursor/plugins/symbiopowers ──────────
      // Earlier installer versions wrote the symlink here; Cursor never read it.
      const legacyLink = join(TARGET, ".cursor", "plugins", "symbiopowers");
      try {
        const legacyStat = lstatSync(legacyLink);
        if (legacyStat.isSymbolicLink() || legacyStat.isDirectory()) {
          rmSync(legacyLink, { recursive: true, force: true });
          console.log(dim("  Removed legacy .cursor/plugins/symbiopowers"));
        }
      } catch {
        // Not present — nothing to clean.
      }
    },
  },

  codex: {
    name: "Codex",
    description: "Workspace plugin + hooks.json",
    install({ manifest }) {
      console.log(green("  Installing for Codex..."));

      ensurePluginClone();
      if (!manifest.filesCreated.includes("plugins/symbiopowers")) {
        manifest.filesCreated.push("plugins/symbiopowers");
      }

      // Create .agents/plugins/marketplace.json (backup if already exists).
      const agentsDir = join(TARGET, ".agents", "plugins");
      ensureDir(agentsDir);

      const marketplacePath = join(agentsDir, "marketplace.json");
      backupBeforeReplace(TARGET, marketplacePath, manifest);

      const marketplace = {
        name: "symbiopowers-marketplace",
        plugins: [
          {
            name: "symbiopowers",
            source: {
              source: "local",
              path: `./${PLUGIN_DIR}`,
            },
            policy: {
              installation: "AVAILABLE",
            },
          },
        ],
      };
      writeJson(marketplacePath, marketplace);
      if (!manifest.filesReplaced.some((e) => e.file === ".agents/plugins/marketplace.json")) {
        // Only track as "created" if it wasn't already in filesReplaced.
        manifest.filesCreated.push(".agents/plugins/marketplace.json");
      }

      // Copy hooks config (backup if already exists).
      const codexDir = join(TARGET, ".codex");
      ensureDir(codexDir);

      const codexHooksPath = join(codexDir, "hooks.json");
      backupBeforeReplace(TARGET, codexHooksPath, manifest);

      const hooksSource = join(TARGET, PLUGIN_DIR, "hooks", "hooks-codex.json");
      if (existsSync(hooksSource)) {
        const hooksContent = readFileSync(hooksSource, "utf-8");
        writeFileSync(codexHooksPath, hooksContent);
        if (!manifest.filesReplaced.some((e) => e.file === ".codex/hooks.json")) {
          manifest.filesCreated.push(".codex/hooks.json");
        }
      }

      console.log(green("  Created .agents/plugins/marketplace.json"));
      console.log(green("  Created .codex/hooks.json"));
    },
  },

  gemini: {
    name: "Gemini CLI",
    description: "Extension install command (with --auto-update)",
    install({ manifest }) {
      console.log(green("  Installing for Gemini CLI..."));

      ensurePluginClone();
      if (!manifest.filesCreated.includes("plugins/symbiopowers")) {
        manifest.filesCreated.push("plugins/symbiopowers");
      }

      try {
        execSync(
          `gemini extensions install "${REPO_URL}" --auto-update --consent`,
          { stdio: "inherit", cwd: TARGET },
        );
        console.log(green("  Gemini extension installed (auto-update enabled)"));
        manifest.geminiExtension = true;
      } catch {
        console.log(yellow("  Could not run 'gemini extensions install'."));
        console.log(dim("  Run manually: gemini extensions install " + REPO_URL + " --auto-update --consent"));
      }
    },
  },
};

// ─── AGENTS.md / CLAUDE.md setup ─────────────────────────────────────────────

function setupAgentsMd() {
  const claudeMd = join(TARGET, "CLAUDE.md");
  const agentsMd = join(TARGET, "AGENTS.md");

  if (!existsSync(claudeMd) && !existsSync(agentsMd)) {
    console.log(dim("  No CLAUDE.md or AGENTS.md found — project-init will create them."));
    return;
  }

  // Ensure AGENTS.md symlink exists
  if (existsSync(claudeMd) && !existsSync(agentsMd)) {
    try {
      symlinkSync("CLAUDE.md", agentsMd);
      console.log(green("  Created AGENTS.md → CLAUDE.md symlink"));
    } catch {
      console.log(dim("  Could not create AGENTS.md symlink (may already exist)"));
    }
  }
}

// ─── .gitignore updates ──────────────────────────────────────────────────────

function updateGitignore(manifest) {
  if (!isGitRepo()) return;

  const gitignorePath = join(TARGET, ".gitignore");
  let content = existsSync(gitignorePath)
    ? readFileSync(gitignorePath, "utf-8")
    : "";

  // plugins/symbiopowers is a git clone — should be gitignored.
  // .claude/settings.local.json contains a per-user absolute path.
  // .symbiopowers/backups/ holds pre-replace snapshots of files we touched.
  // NOTE: .symbiopowers/ (the parent) is NOT added; version.json + manifest
  // must be tracked for self-update to work.
  const entries = [];
  if (!content.includes("plugins/symbiopowers/")) entries.push("plugins/symbiopowers/");
  if (!content.includes(".claude/settings.local.json")) entries.push(".claude/settings.local.json");
  if (!content.includes(".symbiopowers/backups/")) entries.push(".symbiopowers/backups/");

  if (entries.length === 0) return;

  const marker = "# symbiopowers (local plugin clone + per-user settings)";
  const block = "\n" + marker + "\n" + entries.join("\n") + "\n";
  writeFileSync(gitignorePath, content.trimEnd() + "\n" + block);
  console.log(green("  Updated .gitignore"));

  if (manifest) {
    manifest.gitignoreBlock.marker = marker;
    manifest.gitignoreBlock.lines = entries;
  }
}

// ─── Project init runner ─────────────────────────────────────────────────────

const INIT_PROMPT =
  "Run /symbiopowers:project-init — initialize the knowledge base for this project. Follow the skill instructions completely.";

function getInitCommand(selectedPlatforms) {
  // Priority: claude-code > cursor > codex > gemini
  const tools = [
    {
      key: "claude-code",
      name: "Claude Code",
      cmd: `claude -p --dangerously-skip-permissions "${INIT_PROMPT}"`,
    },
    {
      key: "cursor",
      name: "Cursor",
      cmd: `cursor agent -p --force "${INIT_PROMPT}"`,
    },
    {
      key: "codex",
      name: "Codex",
      cmd: `codex exec --full-auto "${INIT_PROMPT}"`,
    },
    {
      key: "gemini",
      name: "Gemini CLI",
      cmd: `gemini -p --approval-mode=yolo "${INIT_PROMPT}"`,
    },
  ];

  for (const tool of tools) {
    if (selectedPlatforms.includes(tool.key)) {
      return { name: tool.name, cmd: tool.cmd };
    }
  }
  return null;
}

function runProjectInit(selectedPlatforms) {
  const init = getInitCommand(selectedPlatforms);
  if (!init) {
    console.log(dim("  No CLI available for auto-init."));
    console.log(dim("  Run /symbiopowers:project-init manually in your editor.\n"));
    return;
  }

  console.log(bold(`  Running project-init via ${init.name} CLI...\n`));
  console.log(dim(`  $ ${init.cmd}\n`));

  try {
    execSync(init.cmd, { cwd: TARGET, stdio: "inherit", timeout: 300000 });
    console.log(green("\n  Project initialized!\n"));
  } catch (err) {
    if (err.status === 127) {
      console.log(yellow(`\n  '${init.name}' CLI not found in PATH.`));
      console.log(dim("  Run /symbiopowers:project-init manually in your editor.\n"));
    } else {
      console.log(yellow("\n  project-init did not complete cleanly."));
      console.log(dim("  You can retry with /symbiopowers:project-init in your editor.\n"));
    }
  }
}

// ─── Uninstall ───────────────────────────────────────────────────────────────

async function runUninstall() {
  console.log(bold("\n  symbiopowers uninstaller\n"));
  console.log(dim(`  Target: ${TARGET}\n`));

  const manifest = loadManifest(TARGET);
  if (!manifest) {
    console.log(red("  Cannot find ownership manifest at .symbiopowers/installed-files.json."));
    console.log(dim("  Either the plugin wasn't installed by this CLI, or it's an older install."));
    console.log(dim("  Uninstall manually or re-install first to regenerate the manifest.\n"));
    process.exit(1);
  }

  // Summary
  console.log(bold("  The following will be removed:"));
  for (const rel of manifest.filesCreated) {
    if (rel === ".symbiopowers/version.json" || rel === ".symbiopowers/installed-files.json") continue;
    console.log(`    ${dim("file/dir:")} ${rel}`);
  }
  for (const abs of manifest.externalFilesCreated ?? []) {
    console.log(`    ${dim("external:")} ${abs}`);
  }
  for (const entry of manifest.jsonKeysWritten) {
    console.log(`    ${dim("json key:")} ${entry.file} → ${entry.path}`);
  }
  for (const entry of manifest.filesReplaced) {
    const label = entry.backupPath ? "restore backup:" : "delete file:";
    console.log(`    ${dim(label)} ${entry.file}`);
  }
  if (manifest.geminiExtension) {
    console.log(`    ${dim("gemini extension:")} symbiopowers`);
  }
  if (manifest.gitConfig?.coreHooksPath) {
    console.log(`    ${dim("git config:")} --unset core.hooksPath (if still ${manifest.gitConfig.coreHooksPath})`);
  }
  if (manifest.packageJsonPrepare) {
    console.log(`    ${dim("package.json:")} revert "scripts.prepare" auto-bootstrap entry`);
  }
  console.log();
  console.log(dim("  The following are kept intact: docs/, CLAUDE.md, AGENTS.md.\n"));

  const proceed = process.env.SYMBIO_AUTO_CONFIRM
    ? true
    : await confirm({ message: "Proceed?", default: false });
  if (!proceed) {
    console.log(yellow("\n  Cancelled.\n"));
    process.exit(0);
  }

  // 1. Remove files and directories.
  removeFilesCreated(TARGET, manifest);

  // 2. Remove JSON keys from shared config files.
  removeJsonKeys(TARGET, manifest);

  // 3. Restore or delete replaced files.
  restoreBackups(TARGET, manifest);

  // 3b. Reverse bootstrap hook side effects: git config + package.json
  // prepare script. Runs after restoreBackups so the unset happens before
  // we potentially prune an empty .symbiopowers/ dir below.
  uninstallBootstrapHook(TARGET, manifest);

  // 4. Gemini extension.
  if (manifest.geminiExtension) {
    try {
      execSync("gemini extensions uninstall symbiopowers", { stdio: "ignore" });
    } catch {
      // Already gone; ignore.
    }
  }

  // 5. Gitignore block.
  const gi = removeGitignoreBlock(TARGET, manifest);
  if (!gi.removed && gi.reason === "block-modified") {
    console.log(yellow("  Gitignore block modified since install; skipping removal."));
    console.log(dim("  Remove entries manually from .gitignore.\n"));
  }

  // 6. Clean up .symbiopowers/ itself.
  const symbiopowersDir = join(TARGET, ".symbiopowers");
  const markerPath = join(symbiopowersDir, "version.json");
  const manifestPath = join(symbiopowersDir, "installed-files.json");
  try { rmSync(markerPath, { force: true }); } catch {}
  try { rmSync(manifestPath, { force: true }); } catch {}
  try { rmSync(join(symbiopowersDir, "backups"), { recursive: true, force: true }); } catch {}
  // git-hooks/ (wrappers + run.mjs shim) + bootstrap script fallback files
  // are tracked in manifest.filesCreated, so their files are already gone.
  // Remove the now-empty directories so the parent dir can collapse.
  try { rmSync(join(symbiopowersDir, "git-hooks"), { recursive: true, force: true }); } catch {}
  // If the dir is now empty, remove it. If the user put something there,
  // leave it.
  try {
    if (fsExists(symbiopowersDir)) {
      const leftover = readdirSync(symbiopowersDir);
      if (leftover.length === 0) {
        rmSync(symbiopowersDir, { recursive: true, force: true });
      }
    }
  } catch {}

  console.log(green("\n  symbiopowers uninstalled."));
  console.log(dim("  Docs, CLAUDE.md, and AGENTS.md were not touched.\n"));
}

// ─── Main ────────────────────────────────────────────────────────────────────

function parseInstallFlags(argv) {
  const flags = { nonInteractive: false };
  for (const arg of argv) {
    if (arg === "--non-interactive" || arg === "--yes" || arg === "-y" || arg === "--ci") {
      flags.nonInteractive = true;
    }
  }
  if (process.env.SYMBIO_NON_INTERACTIVE) flags.nonInteractive = true;
  return flags;
}

async function main() {
  const command = process.argv[2];

  if (command === "uninstall") {
    await runUninstall();
    return;
  }

  if (command !== "install") {
    console.log(bold("\n  symbiopowers\n"));
    console.log("  Usage:");
    console.log(`    ${cyan("npx symbiopowers install")}               — install into current project`);
    console.log(`    ${cyan("npx symbiopowers install --non-interactive")}  — unattended install (CI, auto-bootstrap)`);
    console.log(`    ${cyan("npx symbiopowers uninstall")}              — remove the plugin (leaves docs/ intact)\n`);
    process.exit(0);
  }

  const flags = parseInstallFlags(process.argv.slice(3));

  console.log(bold("\n  symbiopowers installer\n"));
  console.log(dim(`  Target: ${TARGET}${flags.nonInteractive ? "  (non-interactive)" : ""}\n`));

  if (!isGitRepo()) {
    console.log(red("  Error: current directory is not a git repository."));
    console.log(dim("  Run this command from the root of your project.\n"));
    process.exit(1);
  }

  // Environment doctor — required tools (git, gh) must be present, or we
  // abort with a clear install message. Per-platform CLIs only disable
  // their corresponding checkbox entry.
  const diag = diagnoseEnvironment();
  if (!diag.ok) {
    console.log(red("\n  Installation aborted: required tools are missing.\n"));
    for (const tool of diag.missingRequired) {
      console.log(`    ${red("✗")} ${bold(tool.name)} — ${tool.reason}`);
      console.log(dim("      Install:"));
      for (const line of tool.install.split("\n")) {
        console.log(dim("        " + line.trim()));
      }
      console.log();
    }
    process.exit(1);
  }

  // Report optional platform CLIs that are missing — user-visible heads-up
  // before the checkbox shows disabled rows.
  const missingOptional = Object.entries(diag.platformTools).filter(
    ([, t]) => !t.present,
  );
  if (missingOptional.length > 0) {
    console.log(yellow("  Some platform CLIs were not found on PATH:"));
    for (const [key, tool] of missingOptional) {
      console.log(dim(`    - ${platforms[key].name}: ${tool.cli} (install it to enable this platform)`));
    }
    console.log();
  }

  // Gitignore preflight — the self-update feature requires .symbiopowers/
  // to be tracked. If the user's .gitignore rules would exclude it, abort.
  const preflight = runGitignorePreflight(TARGET);
  if (!preflight.ok) {
    console.log(red("\n  Installation aborted: gitignore conflict."));
    console.log(dim("  " + preflight.message + "\n"));
    process.exit(1);
  }

  // Platform selection. Priority:
  //   1. SYMBIO_PRESELECTED_PLATFORMS env (tests)
  //   2. --non-interactive flag (auto-bootstrap + CI): resolve from existing
  //      manifest, else from detected CLIs
  //   3. interactive checkbox prompt
  let selected;
  if (process.env.SYMBIO_PRESELECTED_PLATFORMS) {
    selected = process.env.SYMBIO_PRESELECTED_PLATFORMS.split(",")
      .map((s) => s.trim())
      .filter((s) => s && Object.prototype.hasOwnProperty.call(platforms, s));
  } else if (flags.nonInteractive) {
    const resolved = resolveNonInteractivePlatforms(
      TARGET,
      diag.platformTools,
      Object.keys(platforms),
    );
    for (const w of resolved.warnings) console.log(yellow(`  ${w}`));
    selected = resolved.platforms;
    if (selected.length === 0) {
      console.log(yellow("\n  No platforms to install for "
        + "(no previous install manifest and no platform CLIs detected on PATH)."));
      console.log(dim("  Install at least one supported CLI (claude, cursor-agent, codex, gemini) "
        + "then re-run.\n"));
      process.exit(0); // exit 0 so auto-bootstrap in fresh envs doesn't fail CI
    }
    console.log(dim(`  Selected platforms (source: ${resolved.source}): ${selected.join(", ")}\n`));
  } else {
    selected = await checkbox({
      message: "Select platforms to install for:",
      choices: Object.entries(platforms).map(([key, p]) => {
        const tool = diag.platformTools[key];
        const available = tool?.present ?? true;
        return {
          name: `${p.name} — ${dim(p.description)}`,
          value: key,
          checked: available,
          disabled: available ? false : `(install ${tool.cli} first)`,
        };
      }),
      required: true,
    });
  }

  if (selected.length === 0) {
    console.log(yellow("\n  No platforms selected. Nothing to do.\n"));
    process.exit(0);
  }

  console.log("");

  // Ownership manifest — threaded through every platform installer so
  // uninstall is a deterministic reverse operation rather than heuristic.
  const manifest = createEmptyManifest(selected);

  // Install each selected platform
  for (const key of selected) {
    platforms[key].install({ manifest });
    console.log("");
  }

  // Setup AGENTS.md/CLAUDE.md
  setupAgentsMd();

  // Update .gitignore
  updateGitignore(manifest);

  // Bootstrap hook — git hooks + optional package.json prepare so fresh
  // clones of the consumer project auto-install without user action.
  try {
    const boot = installBootstrapHook(TARGET, manifest);
    if (boot.mode === "prepare") {
      console.log(green("  Registered prepare npm script for auto-bootstrap on clone"));
    } else {
      console.log(green("  Wrote .symbiopowers/bootstrap.mjs (+ bootstrap.cmd) for manual onboarding"));
    }
    if (!boot.hooksConfigured) {
      console.log(yellow("  Could not set core.hooksPath — auto-bootstrap via git hooks disabled"));
    }
  } catch (err) {
    console.log(yellow(`  Bootstrap hook setup failed: ${err.message}`));
    console.log(dim("  Install succeeded; teammates will need to run install manually.\n"));
  }

  // Version marker — reads tag + sha from the cloned plugin and writes
  // .symbiopowers/version.json in the consumer project.
  const clonedPluginDir = join(TARGET, PLUGIN_DIR);
  writeVersionMarkerFromClone(TARGET, clonedPluginDir);
  manifest.filesCreated.push(".symbiopowers/version.json");

  // Write the manifest last so it reflects every prior side effect.
  writeInstalledFilesManifest(TARGET, manifest);
  manifest.filesCreated.push(".symbiopowers/installed-files.json");

  // Commit installation files
  console.log(bold("\n  Installation complete!\n"));

  let shouldCommit;
  if (process.env.SYMBIO_SKIP_COMMIT) {
    shouldCommit = false;
  } else if (flags.nonInteractive) {
    shouldCommit = true;
  } else {
    shouldCommit = await confirm({
      message: "Commit the installation files?",
      default: true,
    });
  }

  if (shouldCommit) {
    try {
      execSync("git add -A", { cwd: TARGET, stdio: "ignore" });
      execSync(
        'git commit -m "chore: install symbiopowers plugin"',
        { cwd: TARGET, stdio: "inherit" }
      );
      console.log(green("\n  Committed!\n"));
    } catch {
      console.log(yellow("\n  Could not commit (maybe nothing to commit).\n"));
    }
  }

  // Run project-init automatically. Skipped in non-interactive mode (the
  // caller is usually a git hook / npm prepare on a teammate's machine —
  // they shouldn't have a 5-minute Claude/Cursor CLI run surprise them)
  // and in test harnesses.
  if (!process.env.SYMBIO_SKIP_PROJECT_INIT && !flags.nonInteractive) {
    console.log(bold("  Initializing knowledge base...\n"));
    runProjectInit(selected);
  } else if (flags.nonInteractive) {
    console.log(dim("  Skipping project-init in non-interactive mode. "
      + "Run /symbiopowers:project-init manually if this is a fresh project.\n"));
  }
}

main().catch((err) => {
  if (err.name === "ExitPromptError") {
    console.log(dim("\n  Cancelled.\n"));
    process.exit(0);
  }
  console.error(red(`\n  Error: ${err.message}\n`));
  process.exit(1);
});
