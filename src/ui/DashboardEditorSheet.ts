import { setIcon } from "obsidian";
import { t } from "../i18n";
import type MobileDashboardPlugin from "../main";
import type {
  ActivityHeatmapConfig,
  BentoQuickLaunchConfig,
  BentoTile,
  BentoTileActionType,
  ContinueWritingConfig,
  DashboardThemePreset,
  InteractiveTasksConfig,
  QuickCaptureConfig,
  QuickCaptureEntryFormat,
  QuickCaptureTargetMode,
  TasksSourceMode,
  WidgetInstanceState,
} from "../types";
import { createDebounce, type DebouncedFn } from "../utils/debounce";
import { BottomSheet } from "./BottomSheet";

export class DashboardEditorSheet {
  private plugin: MobileDashboardPlugin;
  private sheet: BottomSheet;
  private expandedWidgetId: string | null = null;
  private debouncedWidgetRefresh: DebouncedFn<[string]>;

  constructor(plugin: MobileDashboardPlugin, onClose?: () => void) {
    this.plugin = plugin;
    this.debouncedWidgetRefresh = createDebounce((widgetId: string) => {
      this.plugin.refreshDashboardWidget(widgetId);
    }, 250);

    this.sheet = new BottomSheet({
      title: t("editorTitle"),
      subtitle: t("editorSubtitle"),
      onClose: () => {
        this.debouncedWidgetRefresh.flush();
        onClose?.();
      },
    });
    this.render();
  }

  close(immediate = false): void {
    this.debouncedWidgetRefresh.flush();
    this.sheet.close(immediate);
  }

  private commit(structuralChange = false, widgetId?: string): void {
    this.plugin.requestSaveSettings();
    if (structuralChange) {
      this.plugin.refreshDashboardViews(true);
    } else if (widgetId) {
      this.plugin.refreshDashboardWidget(widgetId);
    } else {
      this.plugin.refreshDashboardViews(false);
    }
  }

  private commitTextInput(widgetId: string): void {
    this.plugin.requestSaveSettings();
    this.debouncedWidgetRefresh(widgetId);
  }

  private render(): void {
    const body = this.sheet.getBody();
    const prevScrollTop = body.scrollTop;
    body.empty();

    // 1. Widgets section
    body.createDiv({
      cls: "omd-sheet-section-label",
      text: t("editorSectionWidgets"),
    });
    const listEl = body.createDiv({ cls: "omd-editor-list" });

    const widgets = this.plugin.settings.widgets;
    widgets.forEach((state, index) => {
      const def = this.plugin.registry.get(state.id);
      if (!def) return;

      const card = listEl.createDiv({
        cls: state.enabled ? "omd-editor-card" : "omd-editor-card is-disabled",
      });

      const row = card.createDiv({ cls: "omd-editor-row" });

      // Icon + Title
      const infoBtn = row.createEl("button", {
        type: "button",
        cls: "omd-editor-info omd-touchable",
      });
      const iconEl = infoBtn.createSpan({ cls: "omd-editor-icon" });
      setIcon(iconEl, def.icon);
      const textCol = infoBtn.createDiv({ cls: "omd-editor-text" });
      textCol.createDiv({ cls: "omd-editor-title", text: def.title });
      textCol.createDiv({ cls: "omd-editor-desc", text: def.description });

      const chevron = infoBtn.createSpan({
        cls:
          this.expandedWidgetId === state.id
            ? "omd-editor-chevron is-open"
            : "omd-editor-chevron",
      });
      setIcon(chevron, "chevron-down");

      infoBtn.addEventListener("click", () => {
        this.expandedWidgetId =
          this.expandedWidgetId === state.id ? null : state.id;
        this.render();
      });

      // Controls: Up, Down, Toggle
      const actions = row.createDiv({ cls: "omd-editor-actions" });

      const upBtn = actions.createEl("button", {
        type: "button",
        cls: "omd-icon-btn omd-touchable",
        attr: { "aria-label": t("editorMoveUpAria") },
      });
      setIcon(upBtn, "chevron-up");
      upBtn.disabled = index === 0;
      upBtn.addEventListener("click", () => {
        if (index <= 0) return;
        const [moved] = widgets.splice(index, 1);
        widgets.splice(index - 1, 0, moved);
        this.commit(true);
        this.render();
      });

      const downBtn = actions.createEl("button", {
        type: "button",
        cls: "omd-icon-btn omd-touchable",
        attr: { "aria-label": t("editorMoveDownAria") },
      });
      setIcon(downBtn, "chevron-down");
      downBtn.disabled = index === widgets.length - 1;
      downBtn.addEventListener("click", () => {
        if (index >= widgets.length - 1) return;
        const [moved] = widgets.splice(index, 1);
        widgets.splice(index + 1, 0, moved);
        this.commit(true);
        this.render();
      });

      const toggleBtn = actions.createEl("button", {
        type: "button",
        cls: state.enabled
          ? "omd-ios-switch is-on omd-touchable"
          : "omd-ios-switch omd-touchable",
        attr: {
          role: "switch",
          "aria-checked": String(state.enabled),
          "aria-label": t("editorToggleWidgetAria", { title: def.title }),
        },
      });
      toggleBtn.createSpan({ cls: "omd-ios-switch-thumb" });
      toggleBtn.addEventListener("click", () => {
        state.enabled = !state.enabled;
        this.commit(true);
        this.render();
      });

      // Expandable per-widget config panel
      if (this.expandedWidgetId === state.id) {
        const panel = card.createDiv({ cls: "omd-editor-panel" });
        this.renderWidgetConfig(panel, state);
      }
    });

    // 2. General dashboard toggles & visual style
    body.createDiv({
      cls: "omd-sheet-section-label",
      text: t("editorSectionBehavior"),
    });
    const styleCard = body.createDiv({
      cls: "omd-editor-card omd-editor-style-card",
    });
    this.addSelectField<DashboardThemePreset>(
      styleCard,
      t("settingThemePreset"),
      this.plugin.settings.themePreset,
      [
        { value: "apple-native", label: t("themeAppleNative") },
        { value: "linear-minimal", label: t("themeLinearMinimal") },
        { value: "liquid-glass", label: t("themeLiquidGlass") },
        { value: "swiss-grid", label: t("themeSwissGrid") },
        { value: "warm-editorial", label: t("themeWarmEditorial") },
        { value: "zero-chrome", label: t("themeZeroChrome") },
      ],
      (val) => {
        this.plugin.settings.themePreset = val;
        this.plugin.requestSaveSettings();
        this.plugin.applyDashboardTheme();
      },
    );

    const generalCard = body.createDiv({
      cls: "omd-editor-card omd-editor-general",
    });

    this.renderGeneralToggle(
      generalCard,
      t("settingOpenOnStartup"),
      this.plugin.settings.openOnStartup,
      (val) => {
        this.plugin.settings.openOnStartup = val;
        this.plugin.requestSaveSettings();
      },
    );

    this.renderGeneralToggle(
      generalCard,
      t("settingReplaceNewTab"),
      this.plugin.settings.replaceNewTab,
      (val) => {
        this.plugin.settings.replaceNewTab = val;
        this.plugin.requestSaveSettings();
      },
    );

    this.renderGeneralToggle(
      generalCard,
      t("settingShowGreeting"),
      this.plugin.settings.showGreeting,
      (val) => {
        this.plugin.settings.showGreeting = val;
        this.commit(true);
      },
    );

    this.renderGeneralToggle(
      generalCard,
      t("settingShowBottomDock"),
      this.plugin.settings.showBottomDock,
      (val) => {
        this.plugin.settings.showBottomDock = val;
        this.commit(true);
      },
    );

    body.scrollTop = prevScrollTop;
  }

  private renderGeneralToggle(
    parent: HTMLElement,
    label: string,
    value: boolean,
    onChange: (val: boolean) => void,
  ): void {
    const row = parent.createDiv({ cls: "omd-general-row" });
    row.createSpan({ cls: "omd-general-label", text: label });

    const sw = row.createEl("button", {
      type: "button",
      cls: value
        ? "omd-ios-switch is-on omd-touchable"
        : "omd-ios-switch omd-touchable",
      attr: {
        role: "switch",
        "aria-checked": String(value),
        "aria-label": label,
      },
    });
    sw.createSpan({ cls: "omd-ios-switch-thumb" });
    sw.addEventListener("click", () => {
      const next = !sw.hasClass("is-on");
      sw.toggleClass("is-on", next);
      sw.setAttr("aria-checked", String(next));
      onChange(next);
    });
  }

  private renderWidgetConfig(
    panel: HTMLElement,
    state: WidgetInstanceState,
  ): void {
    switch (state.id) {
      case "quick-capture":
        this.renderQuickCaptureConfig(
          panel,
          state.config as unknown as QuickCaptureConfig,
        );
        break;
      case "bento-quick-launch":
        this.renderBentoConfig(
          panel,
          state.config as unknown as BentoQuickLaunchConfig,
        );
        break;
      case "continue-writing":
        this.renderContinueWritingConfig(
          panel,
          state.config as unknown as ContinueWritingConfig,
        );
        break;
      case "interactive-tasks":
        this.renderTasksConfig(
          panel,
          state.config as unknown as InteractiveTasksConfig,
        );
        break;
      case "activity-heatmap":
        this.renderHeatmapConfig(
          panel,
          state.config as unknown as ActivityHeatmapConfig,
        );
        break;
      default:
        panel.createDiv({
          cls: "omd-editor-hint",
          text: t("editorNoExtraSettings"),
        });
    }
  }

  private renderQuickCaptureConfig(
    panel: HTMLElement,
    config: QuickCaptureConfig,
  ): void {
    this.addSelectField<QuickCaptureTargetMode>(
      panel,
      t("fieldTargetMode"),
      config.targetMode,
      [
        { value: "inbox", label: t("optInboxFile") },
        { value: "daily", label: t("optDailyNote") },
      ],
      (val) => {
        config.targetMode = val;
        this.commit(false, "quick-capture");
        this.render();
      },
    );

    if (config.targetMode === "inbox") {
      this.addTextField(
        panel,
        t("fieldFilePath"),
        config.inboxPath,
        "Inbox.md",
        (val) => {
          config.inboxPath = val;
          this.commitTextInput("quick-capture");
        },
      );
    } else {
      this.addTextField(
        panel,
        t("fieldDailyFolder"),
        config.dailyFolder,
        "Daily",
        (val) => {
          config.dailyFolder = val;
          this.commitTextInput("quick-capture");
        },
      );
      this.addTextField(
        panel,
        t("fieldDailyFormat"),
        config.dailyFormat,
        "YYYY-MM-DD",
        (val) => {
          config.dailyFormat = val || "YYYY-MM-DD";
          this.commitTextInput("quick-capture");
        },
      );
    }

    this.addSelectField<QuickCaptureEntryFormat>(
      panel,
      t("fieldDefaultFormat"),
      config.entryFormat,
      [
        { value: "timestamp", label: t("optFormatTimestamp") },
        { value: "checkbox", label: t("optFormatCheckbox") },
        { value: "plain", label: t("optFormatPlain") },
      ],
      (val) => {
        config.entryFormat = val;
        this.commit(false, "quick-capture");
      },
    );
  }

  private renderBentoConfig(
    panel: HTMLElement,
    config: BentoQuickLaunchConfig,
  ): void {
    this.addSelectField<string>(
      panel,
      t("fieldMobileGrid"),
      String(config.columns),
      [
        { value: "2", label: t("optCols2") },
        { value: "3", label: t("optCols3") },
      ],
      (val) => {
        config.columns = val === "3" ? 3 : 2;
        this.commit(false, "bento-quick-launch");
      },
    );

    const tilesWrap = panel.createDiv({ cls: "omd-tile-editor-list" });
    config.tiles.forEach((tile, idx) => {
      this.renderBentoTileEditor(tilesWrap, config, tile, idx);
    });

    const addBtn = panel.createEl("button", {
      type: "button",
      cls: "omd-secondary-btn omd-touchable",
    });
    const plusIcon = addBtn.createSpan({ cls: "omd-btn-icon" });
    setIcon(plusIcon, "plus");
    addBtn.createSpan({ text: t("btnAddTile") });

    addBtn.addEventListener("click", () => {
      config.tiles.push({
        id: `tile-${Date.now()}`,
        title: t("tileNewTitle"),
        icon: "star",
        actionType: "note",
        target: "Inbox.md",
        showCount: false,
      });
      this.commit(false, "bento-quick-launch");
      this.render();
    });
  }

  private renderBentoTileEditor(
    parent: HTMLElement,
    config: BentoQuickLaunchConfig,
    tile: BentoTile,
    idx: number,
  ): void {
    const box = parent.createDiv({ cls: "omd-tile-editor-item" });

    const head = box.createDiv({ cls: "omd-tile-editor-head" });
    const nameEl = head.createSpan({
      cls: "omd-tile-editor-name",
      text: tile.title || t("tileFallbackName", { n: idx + 1 }),
    });

    const delBtn = head.createEl("button", {
      type: "button",
      cls: "omd-icon-btn omd-icon-btn-danger omd-touchable",
      attr: { "aria-label": t("tileDeleteAria") },
    });
    setIcon(delBtn, "trash-2");
    delBtn.addEventListener("click", () => {
      config.tiles.splice(idx, 1);
      this.commit(false, "bento-quick-launch");
      this.render();
    });

    const grid = box.createDiv({ cls: "omd-tile-editor-grid" });

    this.addTextField(grid, t("fieldTileTitle"), tile.title, "Note", (val) => {
      tile.title = val;
      nameEl.setText(val || t("tileFallbackName", { n: idx + 1 }));
      this.commitTextInput("bento-quick-launch");
    });

    this.addTextField(
      grid,
      t("fieldTileIcon"),
      tile.icon,
      "file-text",
      (val) => {
        tile.icon = val.trim() || "file-text";
        this.commitTextInput("bento-quick-launch");
      },
    );

    this.addSelectField<BentoTileActionType>(
      grid,
      t("fieldTileAction"),
      tile.actionType,
      [
        { value: "note", label: t("optActionNote") },
        { value: "folder", label: t("optActionFolder") },
        { value: "command", label: t("optActionCommand") },
      ],
      (val) => {
        tile.actionType = val;
        this.commit(false, "bento-quick-launch");
        this.render();
      },
    );

    const targetPlaceholder =
      tile.actionType === "note"
        ? "Folder/Note.md"
        : tile.actionType === "folder"
          ? "Projects"
          : "daily-notes";

    this.addTextField(
      grid,
      t("fieldTileTarget"),
      tile.target,
      targetPlaceholder,
      (val) => {
        tile.target = val;
        this.commitTextInput("bento-quick-launch");
      },
    );

    if (tile.actionType === "folder") {
      const countRow = box.createDiv({ cls: "omd-general-row" });
      countRow.createSpan({
        cls: "omd-general-label",
        text: t("fieldTileShowCount"),
      });
      const sw = countRow.createEl("button", {
        type: "button",
        cls: tile.showCount
          ? "omd-ios-switch is-on omd-touchable"
          : "omd-ios-switch omd-touchable",
        attr: {
          role: "switch",
          "aria-checked": String(tile.showCount),
          "aria-label": t("fieldTileShowCount"),
        },
      });
      sw.createSpan({ cls: "omd-ios-switch-thumb" });
      sw.addEventListener("click", () => {
        tile.showCount = !tile.showCount;
        this.commit(false, "bento-quick-launch");
        this.render();
      });
    }
  }

  private renderContinueWritingConfig(
    panel: HTMLElement,
    config: ContinueWritingConfig,
  ): void {
    this.addTextField(
      panel,
      t("fieldRecentLimit"),
      String(config.limit),
      "8",
      (val) => {
        const parsed = parseInt(val, 10);
        if (!Number.isNaN(parsed)) {
          config.limit = Math.max(1, Math.min(20, parsed));
          this.commitTextInput("continue-writing");
        }
      },
      true,
    );

    this.addTextField(
      panel,
      t("fieldExcludedFolders"),
      config.excludedFolders.join(", "),
      "Templates, Archive",
      (val) => {
        config.excludedFolders = val
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        this.commitTextInput("continue-writing");
      },
    );
  }

  private renderTasksConfig(
    panel: HTMLElement,
    config: InteractiveTasksConfig,
  ): void {
    this.addSelectField<TasksSourceMode>(
      panel,
      t("fieldTasksSource"),
      config.source,
      [
        { value: "daily", label: t("optTasksDaily") },
        { value: "file", label: t("optTasksFile") },
        { value: "folder", label: t("optTasksFolder") },
      ],
      (val) => {
        config.source = val;
        this.commit(false, "interactive-tasks");
        this.render();
      },
    );

    if (config.source === "daily") {
      this.addTextField(
        panel,
        t("fieldDailyFolder"),
        config.dailyFolder,
        "Daily",
        (val) => {
          config.dailyFolder = val;
          this.commitTextInput("interactive-tasks");
        },
      );
      this.addTextField(
        panel,
        t("fieldDailyFormat"),
        config.dailyFormat,
        "YYYY-MM-DD",
        (val) => {
          config.dailyFormat = val || "YYYY-MM-DD";
          this.commitTextInput("interactive-tasks");
        },
      );
    } else {
      this.addTextField(
        panel,
        config.source === "file" ? t("fieldFilePath") : t("fieldFolderPath"),
        config.sourcePath,
        config.source === "file" ? "Inbox.md" : "Projects",
        (val) => {
          config.sourcePath = val;
          this.commitTextInput("interactive-tasks");
        },
      );
    }

    this.addTextField(
      panel,
      t("fieldMaxTasks"),
      String(config.maxTasks),
      "10",
      (val) => {
        const parsed = parseInt(val, 10);
        if (!Number.isNaN(parsed)) {
          config.maxTasks = Math.max(1, Math.min(50, parsed));
          this.commitTextInput("interactive-tasks");
        }
      },
      true,
    );
  }

  private renderHeatmapConfig(
    panel: HTMLElement,
    config: ActivityHeatmapConfig,
  ): void {
    this.addSelectField<string>(
      panel,
      t("fieldHeatmapDays"),
      String(config.days),
      [
        { value: "14", label: t("optDays14") },
        { value: "28", label: t("optDays28") },
        { value: "42", label: t("optDays42") },
      ],
      (val) => {
        config.days = parseInt(val, 10) || 28;
        this.commit(false, "activity-heatmap");
      },
    );
  }

  private addTextField(
    parent: HTMLElement,
    label: string,
    value: string,
    placeholder: string,
    onChange: (val: string) => void,
    numeric = false,
  ): void {
    const field = parent.createDiv({ cls: "omd-field" });
    field.createEl("label", { cls: "omd-field-label", text: label });
    const attrs: Record<string, string> = {
      placeholder,
      autocapitalize: "off",
      autocorrect: "off",
      spellcheck: "false",
    };
    if (numeric) {
      attrs.inputmode = "numeric";
    }
    const input = field.createEl("input", {
      type: "text",
      cls: "omd-field-input",
      value,
      attr: attrs,
    });
    input.addEventListener("input", () => onChange(input.value));
  }

  private addSelectField<T extends string>(
    parent: HTMLElement,
    label: string,
    value: T,
    options: Array<{ value: T; label: string }>,
    onChange: (val: T) => void,
  ): void {
    const field = parent.createDiv({ cls: "omd-field" });
    field.createEl("label", { cls: "omd-field-label", text: label });
    const select = field.createEl("select", { cls: "omd-field-select" });
    for (const opt of options) {
      const optionEl = select.createEl("option", {
        value: opt.value,
        text: opt.label,
      });
      if (opt.value === value) {
        optionEl.selected = true;
      }
    }
    select.addEventListener("change", () => onChange(select.value as T));
  }
}
