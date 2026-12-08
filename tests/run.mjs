import assert from "node:assert/strict";
import esbuild from "esbuild";
import { createRequire } from "node:module";

// Minimal Obsidian + moment mock for Node unit testing (zero external dependencies)
class MockTFile {
  constructor(path, content = "") {
    this.path = path;
    this.basename = path.split("/").pop().replace(/\.md$/, "");
    this.content = content;
    this.stat = { mtime: Date.now(), ctime: Date.now(), size: content.length };
  }
}

class MockTFolder {
  constructor(path) {
    this.path = path;
    this.name = path.split("/").pop();
  }
}

const pad2 = (n) => (n < 10 ? `0${n}` : `${n}`);
const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
let mockLocale = "en";

function mockMoment(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput ?? Date.now());
  return {
    format(pattern) {
      const tokenRe = /\[([^\]]*)\]|YYYY|YY|MMMM|MM|M|DD|D|HH|mm/g;
      return pattern.replace(tokenRe, (m, esc) => {
        if (esc !== undefined) return esc;
        switch (m) {
          case "YYYY": return String(d.getFullYear());
          case "YY": return String(d.getFullYear()).slice(-2);
          case "MMMM": return MONTHS_EN[d.getMonth()];
          case "MM": return pad2(d.getMonth() + 1);
          case "M": return String(d.getMonth() + 1);
          case "DD": return pad2(d.getDate());
          case "D": return String(d.getDate());
          case "HH": return pad2(d.getHours());
          case "mm": return pad2(d.getMinutes());
          default: return m;
        }
      });
    },
  };
}
mockMoment.locale = () => mockLocale;

const obsidianMock = {
  normalizePath(p) {
    return String(p)
      .replace(/\\/g, "/")
      .replace(/\/+/g, "/")
      .replace(/^\/+|\/+$/g, "");
  },
  moment: mockMoment,
  TFile: MockTFile,
  TFolder: MockTFolder,
  Notice: class Notice {},
  PluginSettingTab: class PluginSettingTab {},
  Setting: class Setting {},
  setIcon() {},
  Platform: { isMobile: false },
};

async function loadTsModule(entryPoint) {
  const result = await esbuild.build({
    entryPoints: [entryPoint],
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    external: ["obsidian"],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const localRequire = (id) => {
    if (id === "obsidian") return obsidianMock;
    return createRequire(import.meta.url)(id);
  };
  const fn = new Function("module", "exports", "require", code);
  fn(mod, mod.exports, localRequire);
  return mod.exports;
}

const vault = await loadTsModule("src/utils/vault.ts");
const qc = await loadTsModule("src/widgets/QuickCaptureWidget.ts");
const tasksMod = await loadTsModule("src/widgets/InteractiveTasksWidget.ts");
const bentoMod = await loadTsModule("src/widgets/BentoQuickLaunchWidget.ts");
const cwMod = await loadTsModule("src/widgets/ContinueWritingWidget.ts");
const hmMod = await loadTsModule("src/widgets/ActivityHeatmapWidget.ts");
const settings = await loadTsModule("src/settings.ts");
const { WidgetRegistry } = await loadTsModule("src/widgets/WidgetRegistry.ts");
const i18n = await loadTsModule("src/i18n.ts");

function createMockApp(options = {}) {
  const entries = new Map();
  let createCalls = 0;
  let processCalls = 0;

  if (options.initialFiles) {
    for (const [p, content] of Object.entries(options.initialFiles)) {
      entries.set(p, new MockTFile(p, content));
    }
  }
  if (options.initialFolders) {
    for (const f of options.initialFolders) {
      entries.set(f, new MockTFolder(f));
    }
  }

  return {
    entries,
    get stats() {
      return { createCalls, processCalls };
    },
    internalPlugins: {
      getPluginById(id) {
        if (id === "daily-notes" && options.dailyNotes) {
          return { enabled: true, instance: { options: options.dailyNotes } };
        }
        return null;
      },
    },
    vault: {
      getAbstractFileByPath(p) {
        return entries.get(p) ?? null;
      },
      async createFolder(p) {
        if (entries.has(p)) {
          throw new Error("Folder already exists");
        }
        entries.set(p, new MockTFolder(p));
      },
      async create(p, data) {
        createCalls++;
        if (options.simulateCreateRace && !entries.has(p)) {
          // Another device/sync created the file right before vault.create resolved
          entries.set(p, new MockTFile(p, options.simulateCreateRace));
          throw new Error("File already exists");
        }
        const file = new MockTFile(p, data);
        entries.set(p, file);
        return file;
      },
      async process(file, fn) {
        processCalls++;
        file.content = fn(file.content);
        return file.content;
      },
      async cachedRead(file) {
        return file.content;
      },
      getMarkdownFiles() {
        return Array.from(entries.values()).filter((e) => e instanceof MockTFile);
      },
    },
  };
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("resolveDailyNotePath uses moment and core daily-notes options", () => {
  const d = new Date(2026, 11, 6, 9, 5);
  const appWithDaily = createMockApp({
    dailyNotes: { folder: "Journal", format: "YYYY/MMMM/YYYY-MM-DD" },
  });
  assert.equal(
    vault.resolveDailyNotePath(appWithDaily, "Fallback", "YYYY-MM-DD", d),
    "Journal/2026/December/2026-12-06.md",
  );

  const appFallback = createMockApp();
  assert.equal(
    vault.resolveDailyNotePath(appFallback, "Daily", "YYYY-MM-DD [Log]", d),
    "Daily/2026-12-06 Log.md",
  );
});

test("formatQuickCaptureEntry formats single-line and multiline entries cleanly", () => {
  const d = new Date(2026, 11, 6, 8, 7);
  assert.equal(
    qc.formatQuickCaptureEntry("  Buy coffee ", "timestamp", d),
    "- 08:07 Buy coffee",
  );
  assert.equal(
    qc.formatQuickCaptureEntry("Line 1\nLine 2\nLine 3", "timestamp", d),
    "- 08:07 Line 1\n  Line 2\n  Line 3",
  );
  assert.equal(
    qc.formatQuickCaptureEntry("Task title\nSub detail", "checkbox", d),
    "- [ ] Task title\n  Sub detail",
  );
  assert.equal(
    qc.formatQuickCaptureEntry("Raw\nMultiline", "plain", d),
    "Raw\nMultiline",
  );
});

test("appendToFileSafe creates new file in one step (with optional Daily Note template)", async () => {
  const app = createMockApp({
    dailyNotes: { template: "Templates/Daily.md" },
    initialFiles: { "Templates/Daily.md": "# Daily\n" },
  });

  const file = await vault.appendToFileSafe(app, "Daily/2026-12-06.md", "- 09:00 Hello", {
    useDailyTemplate: true,
  });
  assert.equal(app.stats.createCalls, 1);
  assert.equal(app.stats.processCalls, 0);
  assert.equal(file.content, "# Daily\n- 09:00 Hello\n");
});

test("appendToFileSafe recovers from concurrent 'already exists' race", async () => {
  const app = createMockApp({
    simulateCreateRace: "- 08:00 From Mac\n",
  });

  const file = await vault.appendToFileSafe(app, "Inbox.md", "- 08:01 From iPhone");
  assert.equal(app.stats.createCalls, 1);
  assert.equal(app.stats.processCalls, 1);
  assert.equal(file.content, "- 08:00 From Mac\n- 08:01 From iPhone\n");
});

test("appendToFileSafe rejects when target path is a folder", async () => {
  const app = createMockApp({ initialFolders: ["Inbox.md"] });
  await assert.rejects(
    () => vault.appendToFileSafe(app, "Inbox.md", "test"),
    /folder/i,
  );
});

test("mergeSettings sanitizes corrupt/out-of-range data.json safely", () => {
  const reg = new WidgetRegistry();
  reg.register(new qc.QuickCaptureWidget());
  reg.register(new bentoMod.BentoQuickLaunchWidget());
  reg.register(new cwMod.ContinueWritingWidget());
  reg.register(new tasksMod.InteractiveTasksWidget());
  reg.register(new hmMod.ActivityHeatmapWidget());

  const merged = settings.mergeSettings(
    {
      openOnStartup: "yes",
      replaceNewTab: null,
      themePreset: "non-existent-theme",
      greetingName: 12345,
      widgets: [
        { id: "quick-capture", enabled: "nope", config: { targetMode: "invalid", entryFormat: "bad", inboxPath: 42 } },
        { id: "bento-quick-launch", enabled: true, config: { columns: 99, tiles: [{ title: "Ok", actionType: "bad", target: "X" }, null] } },
        { id: "continue-writing", enabled: true, config: { limit: 999, excludedFolders: ["Archive", 123, "  "] } },
        { id: "interactive-tasks", enabled: true, config: { source: "bad", maxTasks: -5 } },
        { id: "activity-heatmap", enabled: true, config: { days: 1000 } },
      ],
    },
    reg,
  );

  assert.equal(merged.openOnStartup, false);
  assert.equal(merged.themePreset, "apple-native");
  assert.equal(merged.greetingName, "");
  assert.equal(merged.widgets[0].config.targetMode, "inbox");
  assert.equal(merged.widgets[0].config.entryFormat, "timestamp");
  assert.equal(merged.widgets[1].config.columns, 2);
  assert.equal(merged.widgets[1].config.tiles.length, 1);
  assert.equal(merged.widgets[1].config.tiles[0].actionType, "note");
  assert.equal(merged.widgets[2].config.limit, 20);
  assert.deepEqual(merged.widgets[2].config.excludedFolders, ["Archive"]);
  assert.equal(merged.widgets[3].config.source, "daily");
  assert.equal(merged.widgets[3].config.maxTasks, 1);
  assert.equal(merged.widgets[4].config.days, 84);
});

test("InteractiveTasksWidget detects folder renames and ignores raw modify", () => {
  const widget = new tasksMod.InteractiveTasksWidget();
  const app = createMockApp();
  const cfg = { source: "folder", sourcePath: "Projects/Work", dailyFolder: "", dailyFormat: "YYYY-MM-DD", maxTasks: 10 };

  assert.equal(
    widget.isAffectedBy([{ type: "modify", path: "Projects/Work/a.md" }], cfg, app),
    false,
  );
  assert.equal(
    widget.isAffectedBy([{ type: "rename", path: "Projects/Personal", oldPath: "Projects/Work" }], cfg, app),
    true,
  );
  assert.equal(
    widget.isAffectedBy([{ type: "rename", path: "Archive/Work", oldPath: "Projects" }], cfg, app),
    true,
  );
});

test("updateTaskLineInContent handles shifted index, ambiguity, and already-completed tasks", () => {
  const shifted = "New top line\n- [ ] Unique task\n- [ ] Other";
  const resUnique = tasksMod.updateTaskLineInContent(shifted, 0, "- [ ] Unique task");
  assert.equal(resUnique.status, "updated");
  assert.equal(resUnique.content, "New top line\n- [x] Unique task\n- [ ] Other");

  const dup = "Top\n- [ ] Same\n- [ ] Same";
  const resAmb = tasksMod.updateTaskLineInContent(dup, 0, "- [ ] Same");
  assert.equal(resAmb.status, "ambiguous");
  assert.equal(resAmb.content, dup);

  const done = "- [x] Already done";
  const resGone = tasksMod.updateTaskLineInContent(done, 0, "- [ ] Already done");
  assert.equal(resGone.status, "not_found");
});

test("extractPlainPreview strips YAML frontmatter, code fences, and markdown", () => {
  const md = [
    "---",
    "title: Test",
    "---",
    "# Heading",
    "```ts",
    "const hidden = 1;",
    "```",
    "- [ ] Check [[Page|Alias]] and **bold** [link](https://example.com)",
  ].join("\n");
  assert.equal(vault.extractPlainPreview(md), "Heading Check Alias and bold link");
});

test("i18n switches between en and ru locales", () => {
  mockLocale = "en";
  assert.equal(i18n.t("noticeSaved"), "Saved");
  mockLocale = "ru";
  assert.equal(i18n.t("noticeSaved"), "Сохранено");
  assert.equal(i18n.formatStreakUnit(1), "день подряд");
  assert.equal(i18n.formatStreakUnit(3), "дня подряд");
  assert.equal(i18n.formatStreakUnit(5), "дней подряд");
  mockLocale = "en";
});

console.log("Running Mobile Dashboard unit tests...");
let passed = 0;
for (const { name, fn } of tests) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}
console.log(`All ${passed} tests passed.`);
