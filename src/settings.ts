import { App, PluginSettingTab, Setting } from "obsidian";
import { t } from "./i18n";
import type MobileDashboardPlugin from "./main";
import type {
  ActivityHeatmapConfig,
  BentoQuickLaunchConfig,
  BentoTile,
  BentoTileActionType,
  ContinueWritingConfig,
  DashboardSettings,
  DashboardThemePreset,
  InteractiveTasksConfig,
  QuickCaptureConfig,
  QuickCaptureEntryFormat,
  QuickCaptureTargetMode,
  TasksSourceMode,
  WidgetInstanceState,
} from "./types";
import { createDebounce, type DebouncedFn } from "./utils/debounce";
import type { WidgetRegistry } from "./widgets/WidgetRegistry";

function asString(val: unknown, fallback: string): string {
  return typeof val === "string" ? val : fallback;
}

function asBoolean(val: unknown, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

function asClampedInt(
  val: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function asEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof val === "string" && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

function sanitizeBentoTiles(raw: unknown, fallback: BentoTile[]): BentoTile[] {
  if (!Array.isArray(raw)) return fallback;
  const result: BentoTile[] = [];
  const validActions: readonly BentoTileActionType[] = [
    "note",
    "folder",
    "command",
  ];

  raw.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    result.push({
      id: asString(obj.id, `tile-${idx}`).trim() || `tile-${idx}`,
      title: asString(obj.title, ""),
      icon: asString(obj.icon, "file-text").trim() || "file-text",
      actionType: asEnum(obj.actionType, validActions, "note"),
      target: asString(obj.target, ""),
      showCount: asBoolean(obj.showCount, false),
    });
  });

  return result;
}

function sanitizeWidgetConfig(
  widgetId: string,
  rawConfig: unknown,
  defaultConfig: Record<string, unknown>,
): Record<string, unknown> {
  const src =
    rawConfig && typeof rawConfig === "object"
      ? (rawConfig as Record<string, unknown>)
      : {};

  switch (widgetId) {
    case "quick-capture": {
      const def = defaultConfig as unknown as QuickCaptureConfig;
      const validTargets: readonly QuickCaptureTargetMode[] = ["inbox", "daily"];
      const validFormats: readonly QuickCaptureEntryFormat[] = [
        "timestamp",
        "checkbox",
        "plain",
      ];
      const sanitized: QuickCaptureConfig = {
        targetMode: asEnum(src.targetMode, validTargets, def.targetMode),
        inboxPath: asString(src.inboxPath, def.inboxPath),
        dailyFolder: asString(src.dailyFolder, def.dailyFolder),
        dailyFormat: asString(src.dailyFormat, def.dailyFormat) || "YYYY-MM-DD",
        entryFormat: asEnum(src.entryFormat, validFormats, def.entryFormat),
        placeholder: asString(src.placeholder, def.placeholder),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case "bento-quick-launch": {
      const def = defaultConfig as unknown as BentoQuickLaunchConfig;
      const cols = src.columns === 3 ? 3 : 2;
      const sanitized: BentoQuickLaunchConfig = {
        columns: cols,
        tiles: sanitizeBentoTiles(src.tiles, def.tiles),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case "continue-writing": {
      const def = defaultConfig as unknown as ContinueWritingConfig;
      const excluded = Array.isArray(src.excludedFolders)
        ? src.excludedFolders
            .filter((s): s is string => typeof s === "string")
            .map((s) => s.trim())
            .filter(Boolean)
        : def.excludedFolders;
      const sanitized: ContinueWritingConfig = {
        limit: asClampedInt(src.limit, 1, 20, def.limit),
        excludedFolders: excluded,
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case "interactive-tasks": {
      const def = defaultConfig as unknown as InteractiveTasksConfig;
      const validSources: readonly TasksSourceMode[] = ["daily", "file", "folder"];
      const sanitized: InteractiveTasksConfig = {
        source: asEnum(src.source, validSources, def.source),
        sourcePath: asString(src.sourcePath, def.sourcePath),
        dailyFolder: asString(src.dailyFolder, def.dailyFolder),
        dailyFormat: asString(src.dailyFormat, def.dailyFormat) || "YYYY-MM-DD",
        maxTasks: asClampedInt(src.maxTasks, 1, 50, def.maxTasks),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    case "activity-heatmap": {
      const def = defaultConfig as unknown as ActivityHeatmapConfig;
      const sanitized: ActivityHeatmapConfig = {
        days: asClampedInt(src.days, 7, 84, def.days),
      };
      return sanitized as unknown as Record<string, unknown>;
    }

    default:
      return { ...defaultConfig, ...src };
  }
}

const VALID_THEME_PRESETS: readonly DashboardThemePreset[] = [
  "apple-native",
  "linear-minimal",
  "liquid-glass",
  "swiss-grid",
  "warm-editorial",
  "zero-chrome",
];

const DEFAULT_DISABLED_WIDGETS = new Set<string>([
  "quick-capture",
  "activity-heatmap",
]);

export function buildDefaultSettings(
  registry: WidgetRegistry,
): DashboardSettings {
  const widgets: WidgetInstanceState[] = registry.getAll().map((widget) => ({
    id: widget.id,
    enabled: !DEFAULT_DISABLED_WIDGETS.has(widget.id),
    config: widget.getDefaultConfig() as Record<string, unknown>,
  }));

  return {
    openOnStartup: false,
    replaceNewTab: false,
    showGreeting: true,
    showBottomDock: false,
    themePreset: "apple-native",
    greetingName: "",
    widgets,
  };
}

export function mergeSettings(
  saved: Partial<DashboardSettings> | null | undefined,
  registry: WidgetRegistry,
): DashboardSettings {
  const defaults = buildDefaultSettings(registry);
  if (!saved || typeof saved !== "object") return defaults;

  const merged: DashboardSettings = {
    openOnStartup: asBoolean(saved.openOnStartup, defaults.openOnStartup),
    replaceNewTab: asBoolean(saved.replaceNewTab, defaults.replaceNewTab),
    showGreeting: asBoolean(saved.showGreeting, defaults.showGreeting),
    showBottomDock: asBoolean(saved.showBottomDock, defaults.showBottomDock),
    themePreset: asEnum(
      saved.themePreset,
      VALID_THEME_PRESETS,
      defaults.themePreset,
    ),
    greetingName: asString(saved.greetingName, defaults.greetingName),
    widgets: [],
  };

  const seenIds = new Set<string>();
  const savedWidgets = Array.isArray(saved.widgets) ? saved.widgets : [];

  for (const item of savedWidgets) {
    if (!item || typeof item !== "object" || typeof item.id !== "string") {
      continue;
    }
    const widget = registry.get(item.id);
    if (!widget || seenIds.has(item.id)) continue;

    seenIds.add(item.id);
    const defaultConfig = widget.getDefaultConfig() as Record<string, unknown>;
    merged.widgets.push({
      id: item.id,
      enabled: asBoolean(item.enabled, true),
      config: sanitizeWidgetConfig(item.id, item.config, defaultConfig),
    });
  }

  // Append any newly added widgets that weren't in saved data.json
  for (const widget of registry.getAll()) {
    if (!seenIds.has(widget.id)) {
      merged.widgets.push({
        id: widget.id,
        enabled: true,
        config: widget.getDefaultConfig() as Record<string, unknown>,
      });
    }
  }

  return merged;
}

export class DashboardSettingTab extends PluginSettingTab {
  private plugin: MobileDashboardPlugin;
  private debouncedHeaderRefresh: DebouncedFn<[]>;

  constructor(app: App, plugin: MobileDashboardPlugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.debouncedHeaderRefresh = createDebounce(() => {
      this.plugin.refreshDashboardViews(true);
    }, 250);
  }

  override hide(): void {
    this.debouncedHeaderRefresh.cancel();
    super.hide();
  }

  cancelPending(): void {
    this.debouncedHeaderRefresh.cancel();
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName(t("settingHeadingGeneral"))
      .setHeading();

    new Setting(containerEl)
      .setName(t("settingOpenOnStartup"))
      .setDesc(t("settingOpenOnStartupDesc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.openOnStartup)
          .onChange((value) => {
            this.plugin.settings.openOnStartup = value;
            this.plugin.requestSaveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t("settingReplaceNewTab"))
      .setDesc(t("settingReplaceNewTabDesc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.replaceNewTab)
          .onChange((value) => {
            this.plugin.settings.replaceNewTab = value;
            this.plugin.requestSaveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t("settingShowGreeting"))
      .setDesc(t("settingShowGreetingDesc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showGreeting)
          .onChange((value) => {
            this.plugin.settings.showGreeting = value;
            this.plugin.requestSaveSettings();
            this.plugin.refreshDashboardViews(true);
          }),
      );

    new Setting(containerEl)
      .setName(t("settingThemePreset"))
      .setDesc(t("settingThemePresetDesc"))
      .addDropdown((dropdown) =>
        dropdown
          .addOption("apple-native", t("themeAppleNative"))
          .addOption("linear-minimal", t("themeLinearMinimal"))
          .addOption("liquid-glass", t("themeLiquidGlass"))
          .addOption("swiss-grid", t("themeSwissGrid"))
          .addOption("warm-editorial", t("themeWarmEditorial"))
          .addOption("zero-chrome", t("themeZeroChrome"))
          .setValue(this.plugin.settings.themePreset)
          .onChange((value) => {
            this.plugin.settings.themePreset = value as DashboardThemePreset;
            this.plugin.requestSaveSettings();
            this.plugin.refreshDashboardViews(true);
          }),
      );

    new Setting(containerEl)
      .setName(t("settingShowBottomDock"))
      .setDesc(t("settingShowBottomDockDesc"))
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showBottomDock)
          .onChange((value) => {
            this.plugin.settings.showBottomDock = value;
            this.plugin.requestSaveSettings();
            this.plugin.refreshDashboardViews(true);
          }),
      );

    new Setting(containerEl)
      .setName(t("settingGreetingName"))
      .setDesc(t("settingGreetingNameDesc"))
      .addText((text) =>
        text
          .setPlaceholder(t("settingGreetingNamePlaceholder"))
          .setValue(this.plugin.settings.greetingName)
          .onChange((value) => {
            this.plugin.settings.greetingName = value.trim();
            this.plugin.requestSaveSettings();
            this.debouncedHeaderRefresh();
          }),
      );

    new Setting(containerEl)
      .setName(t("settingHeadingWidgets"))
      .setHeading();

    new Setting(containerEl)
      .setName(t("settingWidgetsAndOrder"))
      .setDesc(t("settingWidgetsAndOrderDesc"))
      .addButton((btn) =>
        btn
          .setButtonText(t("settingOpenEditorBtn"))
          .setCta()
          .onClick(() => {
            this.plugin.openEditorSheet();
          }),
      );
  }
}
