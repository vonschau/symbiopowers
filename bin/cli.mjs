#!/usr/bin/env node

import { checkbox, confirm } from "@inquirer/prompts";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readFileSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

function ensurePluginClone() {
  const dest = join(TARGET, PLUGIN_DIR);
  ensureDir(join(TARGET, "plugins"));
  clonePlugin(dest);
  return dest;
}

const platforms = {
  "claude-code": {
    name: "Claude Code",
    description: "settings.json hooks + plugin marketplace",
    install() {
      console.log(green("  Installing for Claude Code..."));

      ensurePluginClone();

      // Create .claude/settings.json with hooks (relative paths, portable)
      const claudeDir = join(TARGET, ".claude");
      ensureDir(claudeDir);

      const settingsPath = join(claudeDir, "settings.json");

      const settings = existsSync(settingsPath)
        ? JSON.parse(readFileSync(settingsPath, "utf-8"))
        : {};

      settings.hooks = settings.hooks || {};

      settings.hooks.UserPromptSubmit = [
        {
          matcher: "",
          hooks: [
            {
              type: "command",
              command: `"${PLUGIN_HOOKS}/evaluate-skills"`,
              timeout: 10000,
            },
          ],
        },
      ];

      settings.hooks.PreToolUse = [
        {
          matcher: "Bash",
          hooks: [
            {
              type: "command",
              command: `"${PLUGIN_HOOKS}/guard-baseline"`,
              timeout: 5000,
            },
          ],
        },
      ];

      writeJson(settingsPath, settings);
      console.log(green("  Created .claude/settings.json with hooks"));
      console.log(dim(`  Tip: also run: claude plugin install symbiopowers`));
    },
  },

  cursor: {
    name: "Cursor",
    description: "Plugin symlink into .cursor/plugins/",
    install() {
      console.log(green("  Installing for Cursor..."));

      ensurePluginClone();

      // Symlink from .cursor/plugins/symbiopowers → ../../plugins/symbiopowers
      const cursorPluginsDir = join(TARGET, ".cursor", "plugins");
      ensureDir(cursorPluginsDir);

      const symlinkPath = join(cursorPluginsDir, "symbiopowers");
      if (!existsSync(symlinkPath)) {
        try {
          symlinkSync("../../plugins/symbiopowers", symlinkPath);
          console.log(green("  Created .cursor/plugins/symbiopowers → ../../plugins/symbiopowers"));
        } catch {
          // Fallback: clone directly if symlink fails (e.g. Windows)
          clonePlugin(symlinkPath);
          console.log(green("  Plugin cloned to .cursor/plugins/symbiopowers"));
        }
      } else {
        console.log(dim("  .cursor/plugins/symbiopowers already exists"));
      }
    },
  },

  codex: {
    name: "Codex",
    description: "Workspace plugin + hooks.json",
    install() {
      console.log(green("  Installing for Codex..."));

      ensurePluginClone();

      // Create .agents/plugins/marketplace.json
      const agentsDir = join(TARGET, ".agents", "plugins");
      ensureDir(agentsDir);

      const marketplacePath = join(agentsDir, "marketplace.json");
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

      // Copy hooks config
      const codexDir = join(TARGET, ".codex");
      ensureDir(codexDir);

      const hooksSource = join(TARGET, PLUGIN_DIR, "hooks", "hooks-codex.json");
      if (existsSync(hooksSource)) {
        const hooksContent = readFileSync(hooksSource, "utf-8");
        writeFileSync(join(codexDir, "hooks.json"), hooksContent);
      }

      console.log(green("  Created .agents/plugins/marketplace.json"));
      console.log(green("  Created .codex/hooks.json"));
    },
  },

  gemini: {
    name: "Gemini CLI",
    description: "Extension install command",
    install() {
      console.log(green("  Installing for Gemini CLI..."));

      ensurePluginClone();

      try {
        execSync(`gemini extensions install "${REPO_URL}"`, {
          stdio: "inherit",
          cwd: TARGET,
        });
        console.log(green("  Gemini extension installed"));
      } catch {
        console.log(yellow("  Could not run 'gemini extensions install'."));
        console.log(dim("  Run manually: gemini extensions install " + REPO_URL));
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

function updateGitignore() {
  if (!isGitRepo()) return;

  const gitignorePath = join(TARGET, ".gitignore");
  let content = existsSync(gitignorePath)
    ? readFileSync(gitignorePath, "utf-8")
    : "";

  // plugins/symbiopowers is a git clone — should be gitignored
  if (content.includes("plugins/symbiopowers")) return;

  const block = "\n# symbiopowers (local plugin clone)\nplugins/symbiopowers/\n";
  writeFileSync(gitignorePath, content.trimEnd() + "\n" + block);
  console.log(green("  Updated .gitignore"));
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

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const command = process.argv[2];

  if (command !== "install") {
    console.log(bold("\n  symbiopowers\n"));
    console.log("  Usage:");
    console.log(`    ${cyan("npx symbiopowers install")}  — install into current project\n`);
    process.exit(0);
  }

  console.log(bold("\n  symbiopowers installer\n"));
  console.log(dim(`  Target: ${TARGET}\n`));

  if (!isGitRepo()) {
    console.log(red("  Error: current directory is not a git repository."));
    console.log(dim("  Run this command from the root of your project.\n"));
    process.exit(1);
  }

  // Platform selection
  const selected = await checkbox({
    message: "Select platforms to install for:",
    choices: Object.entries(platforms).map(([key, p]) => ({
      name: `${p.name} — ${dim(p.description)}`,
      value: key,
      checked: true,
    })),
    required: true,
  });

  if (selected.length === 0) {
    console.log(yellow("\n  No platforms selected. Nothing to do.\n"));
    process.exit(0);
  }

  console.log("");

  // Install each selected platform
  for (const key of selected) {
    platforms[key].install();
    console.log("");
  }

  // Setup AGENTS.md/CLAUDE.md
  setupAgentsMd();

  // Update .gitignore
  updateGitignore();

  // Commit installation files
  console.log(bold("\n  Installation complete!\n"));

  const shouldCommit = await confirm({
    message: "Commit the installation files?",
    default: true,
  });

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

  // Run project-init automatically
  console.log(bold("  Initializing knowledge base...\n"));
  runProjectInit(selected);
}

main().catch((err) => {
  if (err.name === "ExitPromptError") {
    console.log(dim("\n  Cancelled.\n"));
    process.exit(0);
  }
  console.error(red(`\n  Error: ${err.message}\n`));
  process.exit(1);
});
