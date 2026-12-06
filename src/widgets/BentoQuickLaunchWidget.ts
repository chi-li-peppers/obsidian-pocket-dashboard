import { Notice, TFile, setIcon } from "obsidian";
import { t } from "../i18n";
import type {
  BentoQuickLaunchConfig,
  BentoTile,
  VaultChangeEvent,
} from "../types";
import {
  countMarkdownFilesInFolder,
  executeObsidianCommand,
  normalizeMarkdownPath,
  openFolderInSearch,
} from "../utils/vault";
import { DashboardWidget, type WidgetContext } from "./DashboardWidget";

export class BentoQuickLaunchWidget extends DashboardWidget<BentoQuickLaunchConfig> {
  readonly id = "bento-quick-launch";
  get title(): string {
    return t("widgetBentoTitle");
  }
  readonly icon = "layout-grid";
  get description(): string {
    return t("widgetBentoDesc");
  }

  getDefaultConfig(): BentoQuickLaunchConfig {
    return {
      columns: 2,
      tiles: [
        {
          id: "tile-daily",
          title: "Daily Note",
          icon: "calendar",
          actionType: "command",
          target: "daily-notes",
          showCount: false,
        },
        {
          id: "tile-inbox",
          title: "Inbox",
          icon: "inbox",
          actionType: "note",
          target: "Inbox.md",
          showCount: false,
        },
        {
          id: "tile-search",
          title: "Search",
          icon: "search",
          actionType: "command",
          target: "global-search:open",
          showCount: false,
        },
        {
          id: "tile-bookmarks",
          title: "Bookmarks",
          icon: "bookmark",
          actionType: "command",
          target: "bookmarks:open",
          showCount: false,
        },
      ],
    };
  }

  override isAffectedBy(
    events: VaultChangeEvent[],
    config: BentoQuickLaunchConfig,
  ): boolean {
    const hasFolderCountTile = config.tiles.some(
      (tile) => tile.actionType === "folder" && tile.showCount,
    );
    if (!hasFolderCountTile) return false;
    return events.some(
      (e) => e.type === "create" || e.type === "delete" || e.type === "rename",
    );
  }

  render(
    containerEl: HTMLElement,
    context: WidgetContext<BentoQuickLaunchConfig>,
  ): void {
    containerEl.empty();

    const { tiles, columns } = context.config;
    if (!tiles.length) {
      const empty = containerEl.createDiv({ cls: "omd-empty-state" });
      empty.setText(t("bentoEmpty"));
      return;
    }

    const grid = containerEl.createDiv({
      cls: `omd-bento-grid omd-bento-cols-${columns === 3 ? 3 : 2}`,
    });

    for (const tile of tiles) {
      const card = grid.createEl("button", {
        type: "button",
        cls: "omd-bento-tile omd-touchable",
      });

      const headerRow = card.createDiv({ cls: "omd-bento-tile-top" });
      const iconEl = headerRow.createDiv({ cls: "omd-bento-icon" });
      setIcon(iconEl, tile.icon || "file-text");

      if (tile.actionType === "folder" && tile.showCount) {
        const count = countMarkdownFilesInFolder(context.app, tile.target);
        headerRow.createSpan({
          cls: "omd-bento-badge",
          text: String(count),
        });
      }

      card.createDiv({
        cls: "omd-bento-title",
        text: tile.title || t("bentoUntitled"),
      });

      card.addEventListener("click", () => {
        void this.handleTileTap(tile, context);
      });
    }
  }

  private async handleTileTap(
    tile: BentoTile,
    context: WidgetContext<BentoQuickLaunchConfig>,
  ): Promise<void> {
    const target = tile.target.trim();
    if (!target && tile.actionType !== "folder") {
      new Notice(t("noticeTileNoTarget"));
      return;
    }

    if (tile.actionType === "note") {
      const normalized = normalizeMarkdownPath(target);
      const file = context.app.vault.getAbstractFileByPath(normalized);
      if (file instanceof TFile) {
        await context.app.workspace.getLeaf(false).openFile(file);
      } else {
        new Notice(t("noticeNoteNotFound", { path: normalized }));
      }
      return;
    }

    if (tile.actionType === "folder") {
      openFolderInSearch(context.app, target);
      return;
    }

    if (tile.actionType === "command") {
      const executed = executeObsidianCommand(context.app, target);
      if (!executed) {
        new Notice(t("noticeCommandNotFound", { id: target }));
      }
    }
  }
}
