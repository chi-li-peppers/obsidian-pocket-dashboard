import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { t } from "./i18n";
import { DashboardSettingTab, mergeSettings } from "./settings";
import {
  VIEW_TYPE_DASHBOARD,
  type DashboardSettings,
  type QuickCaptureConfig,
} from "./types";
import { BottomSheet } from "./ui/BottomSheet";
import { DashboardEditorSheet } from "./ui/DashboardEditorSheet";
import { openQuickCaptureSheet } from "./ui/QuickCaptureSheet";
import { createDebounce, type DebouncedFn } from "./utils/debounce";
import { DashboardView } from "./views/DashboardView";
import { ActivityHeatmapWidget } from "./widgets/ActivityHeatmapWidget";
import { BentoQuickLaunchWidget } from "./widgets/BentoQuickLaunchWidget";
import { ContinueWritingWidget } from "./widgets/ContinueWritingWidget";
import { InteractiveTasksWidget } from "./widgets/InteractiveTasksWidget";
import { QuickCaptureWidget } from "./widgets/QuickCaptureWidget";
import { WidgetRegistry } from "./widgets/WidgetRegistry";

export default class MobileDashboardPlugin extends Plugin {
  settings!: DashboardSettings;
  registry = new WidgetRegistry();
  private saveDebounced!: DebouncedFn<[]>;
  private saveQueue: Promise<void> = Promise.resolve();
  private lastSavedJson = "";
  private settingTab: DashboardSettingTab | null = null;
  private activeEditorSheet: DashboardEditorSheet | null = null;
  private activeQuickCaptureSheet: BottomSheet | null = null;
  private replacingLeaves = new WeakSet<WorkspaceLeaf>();
  private activatingDashboard = false;

  async onload(): Promise<void> {
    this.registerWidgets();
    await this.loadSettings();

    // Debounced data.json write (1200ms) with sequential queue & diff check for iCloud safety
    this.saveDebounced = createDebounce(() => {
      this.enqueueSettingsSave();
    }, 1200);

    // Flush pending settings save before iOS suspends the WebView
    this.registerDomEvent(activeDocument, "visibilitychange", () => {
      if (activeDocument.visibilityState === "hidden") {
        this.saveDebounced.flush();
      }
    });

    this.registerView(
      VIEW_TYPE_DASHBOARD,
      (leaf) => new DashboardView(leaf, this),
    );

    this.addRibbonIcon("layout-dashboard", t("ribbonOpen"), () => {
      void this.activateDashboard();
    });

    this.addCommand({
      id: "open",
      name: t("cmdOpen"),
      callback: () => {
        void this.activateDashboard();
      },
    });

    this.addCommand({
      id: "quick-capture",
      name: t("cmdQuickCapture"),
      callback: () => {
        this.openQuickCapture();
      },
    });

    this.addCommand({
      id: "customize",
      name: t("cmdCustomize"),
      callback: () => {
        this.openEditorSheet();
      },
    });

    this.settingTab = new DashboardSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);

    // Replace empty new tabs if enabled
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (!leaf || !this.settings.replaceNewTab) return;
        this.maybeReplaceEmptyLeaf(leaf);
      }),
    );

    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        if (!this.settings.replaceNewTab) return;
        const activeLeaf = this.app.workspace.getMostRecentLeaf();
        if (activeLeaf) {
          this.maybeReplaceEmptyLeaf(activeLeaf);
        }
      }),
    );

    // Open on startup if enabled (without clobbering the user's last active note)
    this.app.workspace.onLayoutReady(() => {
      if (this.settings.openOnStartup) {
        void this.activateDashboard(true);
      }
    });
  }

  onunload(): void {
    this.settingTab?.cancelPending();
    this.saveDebounced?.flush();
    this.activeEditorSheet?.close(true);
    this.activeEditorSheet = null;
    this.activeQuickCaptureSheet?.close(true);
    this.activeQuickCaptureSheet = null;
    BottomSheet.closeAll(true);

    for (const widget of this.registry.getAll()) {
      widget.destroy?.();
    }
  }

  async onExternalSettingsChange(): Promise<void> {
    await this.loadSettings();
    this.refreshDashboardViews(true);
  }

  private registerWidgets(): void {
    this.registry.register(new BentoQuickLaunchWidget());
    this.registry.register(new ContinueWritingWidget());
    this.registry.register(new InteractiveTasksWidget());
    this.registry.register(new QuickCaptureWidget());
    this.registry.register(new ActivityHeatmapWidget());
  }

  async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<DashboardSettings> | null;
    this.settings = mergeSettings(saved, this.registry);
    this.lastSavedJson = JSON.stringify(this.settings);
  }

  requestSaveSettings(): void {
    this.saveDebounced();
  }

  private enqueueSettingsSave(): void {
    const snapshot = JSON.stringify(this.settings);
    if (snapshot === this.lastSavedJson) {
      return;
    }

    const payload = JSON.parse(snapshot) as DashboardSettings;
    this.saveQueue = this.saveQueue.then(async () => {
      if (snapshot === this.lastSavedJson) return;
      try {
        await this.saveData(payload);
        this.lastSavedJson = snapshot;
      } catch (err) {
        console.error("[Mobile Dashboard] Failed to save settings:", err);
        new Notice(t("noticeSettingsSaveFailed"));
      }
    });
  }

  async activateDashboard(preferNewTab = false): Promise<void> {
    if (this.activatingDashboard) return;
    this.activatingDashboard = true;

    try {
      const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
      if (existing.length > 0) {
        await this.app.workspace.revealLeaf(existing[0]);
        return;
      }

      let leaf: WorkspaceLeaf;
      if (preferNewTab) {
        const current = this.app.workspace.getMostRecentLeaf();
        if (
          current &&
          current.getRoot() === this.app.workspace.rootSplit &&
          current.view.getViewType() === "empty"
        ) {
          leaf = current;
        } else {
          leaf = this.app.workspace.getLeaf("tab");
        }
      } else {
        leaf = this.app.workspace.getLeaf(false);
      }

      await leaf.setViewState({
        type: VIEW_TYPE_DASHBOARD,
        active: true,
      });
      await this.app.workspace.revealLeaf(leaf);
    } finally {
      this.activatingDashboard = false;
    }
  }

  refreshDashboardViews(structural = false): void {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    for (const leaf of leaves) {
      if (leaf.view instanceof DashboardView) {
        leaf.view.refresh(structural);
      }
    }
  }

  refreshDashboardWidget(widgetId: string): void {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    for (const leaf of leaves) {
      if (leaf.view instanceof DashboardView) {
        leaf.view.refreshWidget(widgetId);
      }
    }
  }

  applyDashboardTheme(): void {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    for (const leaf of leaves) {
      if (leaf.view instanceof DashboardView) {
        leaf.view.applyThemePreset();
      }
    }
  }

  openEditorSheet(): void {
    this.activeEditorSheet?.close();
    const sheet = new DashboardEditorSheet(this, () => {
      if (this.activeEditorSheet === sheet) {
        this.activeEditorSheet = null;
      }
    });
    this.activeEditorSheet = sheet;
  }

  openQuickCapture(): void {
    if (this.activeQuickCaptureSheet) {
      this.activeQuickCaptureSheet.close(true);
      this.activeQuickCaptureSheet = null;
    }

    const qcState = this.settings.widgets.find((w) => w.id === "quick-capture");
    const qcWidget = this.registry.get("quick-capture");
    const config = (qcState?.config ??
      qcWidget?.getDefaultConfig()) as QuickCaptureConfig;

    const sheet = openQuickCaptureSheet(this.app, config, () => {
      if (this.activeQuickCaptureSheet === sheet) {
        this.activeQuickCaptureSheet = null;
      }
    });
    this.activeQuickCaptureSheet = sheet;
  }

  private maybeReplaceEmptyLeaf(leaf: WorkspaceLeaf): void {
    if (this.activatingDashboard) return;
    if (leaf.view.getViewType() !== "empty") return;
    if (leaf.getRoot() !== this.app.workspace.rootSplit) return;
    if (this.replacingLeaves.has(leaf)) return;

    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD);
    if (existing.length > 0 && existing[0] !== leaf) {
      void this.app.workspace.revealLeaf(existing[0]);
      return;
    }

    this.replacingLeaves.add(leaf);
    void leaf
      .setViewState({
        type: VIEW_TYPE_DASHBOARD,
        active: true,
      })
      .finally(() => {
        this.replacingLeaves.delete(leaf);
      });
  }
}
