import {
  ItemView,
  Notice,
  Platform,
  TAbstractFile,
  WorkspaceLeaf,
  normalizePath,
  setIcon,
} from "obsidian";
import { getLocale, t } from "../i18n";
import type MobileDashboardPlugin from "../main";
import {
  VIEW_TYPE_DASHBOARD,
  type VaultChangeEvent,
  type VaultChangeType,
} from "../types";
import { createDebounce, type DebouncedFn } from "../utils/debounce";
import { formatHeaderDate, getGreeting, getLocalDateKey } from "../utils/time";
import { computeCurrentStreak, executeObsidianCommand } from "../utils/vault";
import type { WidgetContext } from "../widgets/DashboardWidget";

interface MountedWidget {
  id: string;
  bodyEl: HTMLElement;
}

const RELATIVE_TIME_REFRESH_MS = 5 * 60 * 1000;

export class DashboardView extends ItemView {
  private plugin: MobileDashboardPlugin;
  private rootEl!: HTMLElement;
  private scrollEl!: HTMLElement;
  private widgetsHostEl!: HTMLElement;
  private navHostEl!: HTMLElement;
  private streakCountEl: HTMLElement | null = null;
  private mountedWidgets = new Map<string, MountedWidget>();
  private pendingEvents: VaultChangeEvent[] = [];
  private flushEventsDebounced: DebouncedFn<[]>;
  private lastRenderedDateKey = getLocalDateKey(new Date());
  private lastContinueRenderAt = 0;
  private isClosed = false;
  private fullRefreshDirty = false;
  private dirtyWidgets = new Set<string>();

  constructor(leaf: WorkspaceLeaf, plugin: MobileDashboardPlugin) {
    super(leaf);
    this.plugin = plugin;

    // Debounced 400ms batch processor for vault/metadataCache updates
    this.flushEventsDebounced = createDebounce(() => {
      this.processPendingVaultEvents();
    }, 400);
  }

  getViewType(): string {
    return VIEW_TYPE_DASHBOARD;
  }

  getDisplayText(): string {
    return t("viewTitle");
  }

  getIcon(): string {
    return "layout-dashboard";
  }

  async onOpen(): Promise<void> {
    this.isClosed = false;
    this.fullRefreshDirty = false;
    this.dirtyWidgets.clear();

    this.contentEl.empty();
    this.contentEl.addClass("omd-view-content");
    if (Platform.isMobile) {
      this.contentEl.addClass("is-mobile");
    }

    this.rootEl = this.contentEl.createDiv({ cls: "omd-dashboard-root" });
    this.applyThemePreset();
    this.scrollEl = this.rootEl.createDiv({ cls: "omd-dashboard-scroll" });
    this.widgetsHostEl = this.scrollEl.createDiv({ cls: "omd-dashboard-inner" });
    this.navHostEl = this.rootEl.createDiv({ cls: "omd-nav-host" });

    this.renderFullLayout();
    this.registerResumeListeners();

    // Defer vault/metadataCache subscriptions until layout is ready to avoid cold-start storms
    this.app.workspace.onLayoutReady(() => {
      if (!this.isClosed) {
        this.registerVaultListeners();
      }
    });

    // Flush deferred updates when returning to this dashboard leaf
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (activeLeaf) => {
        if (activeLeaf === this.leaf && !this.isClosed) {
          this.flushDeferredUpdates();
        }
      }),
    );
  }

  async onClose(): Promise<void> {
    this.isClosed = true;
    this.flushEventsDebounced.cancel();
    this.pendingEvents = [];
    this.dirtyWidgets.clear();
    this.fullRefreshDirty = false;
    this.mountedWidgets.clear();
  }

  /**
   * Re-renders either the full layout (when widget order/visibility changes)
   * or updates mounted widgets in place (when widget config changes).
   * Defers work if the view is currently hidden.
   */
  refresh(structural = false): void {
    if (!this.widgetsHostEl || this.isClosed) return;

    if (!this.containerEl.isShown()) {
      if (structural) {
        this.fullRefreshDirty = true;
      } else {
        for (const state of this.plugin.settings.widgets) {
          if (state.enabled) this.dirtyWidgets.add(state.id);
        }
      }
      return;
    }

    if (structural) {
      this.renderFullLayout();
      return;
    }

    for (const state of this.plugin.settings.widgets) {
      if (!state.enabled) continue;
      if (this.mountedWidgets.has(state.id)) {
        this.renderSingleWidget(state.id);
      }
    }
  }

  refreshWidget(widgetId: string): void {
    if (!this.widgetsHostEl || this.isClosed) return;

    if (!this.containerEl.isShown()) {
      this.dirtyWidgets.add(widgetId);
      return;
    }

    if (this.mountedWidgets.has(widgetId)) {
      this.renderSingleWidget(widgetId);
    }
  }

  private flushDeferredUpdates(): void {
    if (!this.containerEl.isShown()) return;

    if (this.fullRefreshDirty) {
      this.fullRefreshDirty = false;
      this.dirtyWidgets.clear();
      this.renderFullLayout();
      return;
    }

    if (this.dirtyWidgets.size > 0) {
      const ids = Array.from(this.dirtyWidgets);
      this.dirtyWidgets.clear();
      for (const id of ids) {
        if (this.mountedWidgets.has(id)) {
          this.renderSingleWidget(id);
        }
      }
    }

    this.checkDateOrTimeRollover();
  }

  applyThemePreset(): void {
    if (!this.rootEl) return;
    this.rootEl.setAttr(
      "data-omd-theme",
      this.plugin.settings.themePreset || "apple-native",
    );
  }

  private renderFullLayout(): void {
    this.applyThemePreset();
    this.lastRenderedDateKey = getLocalDateKey(new Date());
    this.fullRefreshDirty = false;
    this.dirtyWidgets.clear();
    this.widgetsHostEl.empty();
    this.mountedWidgets.clear();

    this.renderHeader(this.widgetsHostEl);

    const widgetsStack = this.widgetsHostEl.createDiv({
      cls: "omd-widgets-stack",
    });

    for (const state of this.plugin.settings.widgets) {
      if (!state.enabled) continue;
      const widget = this.plugin.registry.get(state.id);
      if (!widget) continue;

      const sectionEl = widgetsStack.createEl("section", {
        cls: `omd-widget-section omd-widget-${widget.id}`,
      });

      if (widget.showSectionHeader) {
        const headerEl = sectionEl.createDiv({ cls: "omd-widget-header" });
        const iconEl = headerEl.createSpan({ cls: "omd-widget-header-icon" });
        setIcon(iconEl, widget.icon);
        headerEl.createEl("h2", {
          cls: "omd-widget-header-title",
          text: widget.title,
        });
      }

      const bodyEl = sectionEl.createDiv({ cls: "omd-widget-body" });
      this.mountedWidgets.set(widget.id, { id: widget.id, bodyEl });
      this.renderSingleWidget(widget.id);
    }

    this.renderNavigationChrome();
  }

  private renderHeader(parent: HTMLElement): void {
    const showGreeting = this.plugin.settings.showGreeting;
    const showDock = this.plugin.settings.showBottomDock;
    this.streakCountEl = null;
    if (!showGreeting && showDock) return;

    const header = parent.createEl("header", {
      cls: showGreeting ? "omd-header" : "omd-header is-compact",
    });

    const leftCol = header.createDiv({ cls: "omd-header-left" });
    if (showGreeting) {
      const now = new Date();
      leftCol.createDiv({
        cls: "omd-header-date",
        text: formatHeaderDate(now),
      });

      const greeting = getGreeting(now);
      const name = this.plugin.settings.greetingName.trim();
      leftCol.createEl("h1", {
        cls: "omd-header-greeting",
        text: name ? `${greeting}, ${name}` : greeting,
      });
    }

    const rightCol = header.createDiv({ cls: "omd-header-right" });

    if (showGreeting) {
      const streak = computeCurrentStreak(this.app);
      const streakPill = rightCol.createDiv({
        cls: streak > 0 ? "omd-streak-pill is-active" : "omd-streak-pill",
        attr: { "aria-label": t("heatmapAria") },
      });
      const flameIcon = streakPill.createSpan({ cls: "omd-streak-icon" });
      setIcon(flameIcon, "flame");
      const unit = getLocale() === "ru" ? "д" : "d";
      this.streakCountEl = streakPill.createSpan({
        cls: "omd-streak-val",
        text: `${streak}${unit}`,
      });
    }

    if (!showDock) {
      const editBtn = rightCol.createEl("button", {
        type: "button",
        cls: "omd-header-edit-btn omd-touchable",
        attr: { "aria-label": t("dockCustomize") },
      });
      setIcon(editBtn, "sliders-horizontal");
      editBtn.addEventListener("click", () => {
        this.plugin.openEditorSheet();
      });
    }
  }

  private refreshHeaderStreak(): void {
    if (!this.streakCountEl || !this.streakCountEl.isConnected) return;
    const streak = computeCurrentStreak(this.app);
    const unit = getLocale() === "ru" ? "д" : "d";
    this.streakCountEl.setText(`${streak}${unit}`);
    this.streakCountEl.parentElement?.toggleClass("is-active", streak > 0);
  }

  private renderSingleWidget(widgetId: string): void {
    const mounted = this.mountedWidgets.get(widgetId);
    const widget = this.plugin.registry.get(widgetId);
    const state = this.plugin.settings.widgets.find((w) => w.id === widgetId);
    if (!mounted || !widget || !state) return;

    if (widgetId === "continue-writing") {
      this.lastContinueRenderAt = Date.now();
    }

    const context: WidgetContext<unknown> = {
      app: this.app,
      config: state.config,
      requestRefresh: () => this.renderSingleWidget(widgetId),
      updateConfig: (patch) => {
        if (patch && typeof patch === "object") {
          Object.assign(state.config, patch as Record<string, unknown>);
          this.plugin.requestSaveSettings();
          this.renderSingleWidget(widgetId);
        }
      },
    };

    try {
      const result = widget.render(mounted.bodyEl, context);
      if (result instanceof Promise) {
        void result.catch((err) => {
          console.error(`[Mobile Dashboard] Widget "${widgetId}" error:`, err);
        });
      }
    } catch (err) {
      console.error(`[Mobile Dashboard] Widget "${widgetId}" error:`, err);
    }
  }

  private renderNavigationChrome(): void {
    this.navHostEl.empty();
    if (this.plugin.settings.showBottomDock) {
      this.renderThumbDock(this.navHostEl);
      return;
    }

    const fab = this.navHostEl.createEl("button", {
      type: "button",
      cls: "omd-fab omd-touchable",
      attr: { "aria-label": t("dockCapture") },
    });
    setIcon(fab, "zap");
    fab.addEventListener("click", () => {
      this.triggerQuickCapture();
    });
  }

  private renderThumbDock(parent: HTMLElement): void {
    const dock = parent.createEl("nav", {
      cls: "omd-thumb-dock",
      attr: { "aria-label": t("dockAria") },
    });

    const dockInner = dock.createDiv({ cls: "omd-thumb-dock-inner" });

    const actions: Array<{
      label: string;
      icon: string;
      accent?: boolean;
      onClick: () => void;
    }> = [
      {
        label: t("dockNewNote"),
        icon: "square-pen",
        onClick: () => {
          void this.createQuickNote();
        },
      },
      {
        label: t("dockCapture"),
        icon: "zap",
        accent: true,
        onClick: () => {
          this.triggerQuickCapture();
        },
      },
      {
        label: t("dockSearch"),
        icon: "search",
        onClick: () => {
          const ok = executeObsidianCommand(this.app, "global-search:open");
          if (!ok) {
            new Notice(t("noticeCommandNotFound", { id: "global-search:open" }));
          }
        },
      },
      {
        label: t("dockCustomize"),
        icon: "sliders-horizontal",
        onClick: () => {
          this.plugin.openEditorSheet();
        },
      },
    ];

    for (const action of actions) {
      const btn = dockInner.createEl("button", {
        type: "button",
        cls: action.accent
          ? "omd-dock-btn is-accent omd-touchable"
          : "omd-dock-btn omd-touchable",
        attr: { "aria-label": action.label },
      });
      const iconEl = btn.createSpan({ cls: "omd-dock-icon" });
      setIcon(iconEl, action.icon);
      btn.createSpan({ cls: "omd-dock-label", text: action.label });
      btn.addEventListener("click", action.onClick);
    }
  }

  private async createQuickNote(): Promise<void> {
    try {
      const executed = executeObsidianCommand(
        this.app,
        "file-explorer:new-file",
      );
      if (!executed) {
        const leaf = this.app.workspace.getLeaf(false);
        const activePath = this.app.workspace.getActiveFile()?.path ?? "";
        const parent = this.app.fileManager.getNewFileParent(activePath);
        const baseDir =
          parent.path && parent.path !== "/" ? `${parent.path}/` : "";

        let candidate = normalizePath(`${baseDir}Untitled.md`);
        let counter = 1;
        while (this.app.vault.getAbstractFileByPath(candidate)) {
          candidate = normalizePath(`${baseDir}Untitled ${counter}.md`);
          counter++;
        }

        const file = await this.app.vault.create(candidate, "");
        await leaf.openFile(file);
      }
    } catch (err) {
      console.error("[Mobile Dashboard] Quick Note error:", err);
      new Notice(t("noticeQuickNoteFailed"));
    }
  }

  private triggerQuickCapture(): void {
    const inlineInput = this.widgetsHostEl?.querySelector<HTMLInputElement>(
      ".omd-capture-input",
    );

    if (inlineInput && this.scrollEl) {
      const scrollRect = this.scrollEl.getBoundingClientRect();
      const inputRect = inlineInput.getBoundingClientRect();
      const isVisible =
        inputRect.height > 0 &&
        inputRect.top >= scrollRect.top &&
        inputRect.bottom <= scrollRect.bottom;

      if (isVisible) {
        inlineInput.focus();
        return;
      }
    }

    this.plugin.openQuickCapture();
  }

  private checkDateOrTimeRollover(): void {
    if (this.isClosed || !this.containerEl.isShown()) return;

    const currentKey = getLocalDateKey(new Date());
    if (currentKey !== this.lastRenderedDateKey) {
      this.renderFullLayout();
      return;
    }

    if (
      this.mountedWidgets.has("continue-writing") &&
      Date.now() - this.lastContinueRenderAt > RELATIVE_TIME_REFRESH_MS
    ) {
      this.renderSingleWidget("continue-writing");
    }
  }

  private registerResumeListeners(): void {
    const doc = this.containerEl.doc;
    const win = this.containerEl.win;

    this.registerDomEvent(doc, "visibilitychange", () => {
      if (doc.visibilityState === "visible") {
        this.checkDateOrTimeRollover();
      }
    });

    this.registerDomEvent(win, "focus", () => {
      this.checkDateOrTimeRollover();
    });
  }

  private registerVaultListeners(): void {
    const enqueue = (
      type: VaultChangeType,
      file: TAbstractFile,
      oldPath?: string,
    ): void => {
      this.pendingEvents.push({
        type,
        path: file.path,
        oldPath,
      });
      this.flushEventsDebounced();
    };

    this.registerEvent(
      this.app.vault.on("create", (file) => enqueue("create", file)),
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => enqueue("modify", file)),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => enqueue("delete", file)),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) =>
        enqueue("rename", file, oldPath),
      ),
    );
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) =>
        enqueue("metadata", file),
      ),
    );
  }

  private processPendingVaultEvents(): void {
    if (!this.pendingEvents.length || this.isClosed) return;
    const batch = this.pendingEvents;
    this.pendingEvents = [];

    const isShown = this.containerEl.isShown();

    if (
      isShown &&
      batch.some(
        (e) =>
          e.path.endsWith(".md") &&
          (e.type === "create" || e.type === "modify" || e.type === "delete"),
      )
    ) {
      this.refreshHeaderStreak();
    }

    for (const state of this.plugin.settings.widgets) {
      if (!state.enabled) continue;
      if (!this.mountedWidgets.has(state.id)) continue;
      const widget = this.plugin.registry.get(state.id);
      if (!widget) continue;

      if (widget.isAffectedBy(batch, state.config, this.app)) {
        if (isShown) {
          this.renderSingleWidget(state.id);
        } else {
          this.dirtyWidgets.add(state.id);
        }
      }
    }
  }
}
