import { TFile, setIcon } from "obsidian";
import { t } from "../i18n";
import type { ContinueWritingConfig, VaultChangeEvent } from "../types";
import { formatRelativeTime } from "../utils/time";
import { extractPlainPreview, isPathInFolders } from "../utils/vault";
import { DashboardWidget, type WidgetContext } from "./DashboardWidget";

interface CachedPreview {
  mtime: number;
  preview: string;
}

export class ContinueWritingWidget extends DashboardWidget<ContinueWritingConfig> {
  readonly id = "continue-writing";
  get title(): string {
    return t("widgetContinueTitle");
  }
  readonly icon = "history";
  get description(): string {
    return t("widgetContinueDesc");
  }

  private previewCache = new Map<string, CachedPreview>();
  private renderTokens = new WeakMap<HTMLElement, number>();

  getDefaultConfig(): ContinueWritingConfig {
    return {
      limit: 8,
      excludedFolders: [],
    };
  }

  override isAffectedBy(
    events: VaultChangeEvent[],
    config: ContinueWritingConfig,
  ): boolean {
    let affected = false;
    for (const evt of events) {
      if (evt.type === "delete") {
        this.previewCache.delete(evt.path);
      } else if (evt.type === "rename" && evt.oldPath) {
        this.previewCache.delete(evt.oldPath);
      }

      if (
        evt.type !== "modify" &&
        evt.type !== "create" &&
        evt.type !== "delete" &&
        evt.type !== "rename"
      ) {
        continue;
      }

      const pathMatches =
        evt.path.endsWith(".md") &&
        !isPathInFolders(evt.path, config.excludedFolders);
      const oldPathMatches = Boolean(
        evt.oldPath &&
          evt.oldPath.endsWith(".md") &&
          !isPathInFolders(evt.oldPath, config.excludedFolders),
      );

      if (pathMatches || oldPathMatches) {
        affected = true;
      }
    }
    return affected;
  }

  override destroy(): void {
    this.previewCache.clear();
  }

  async render(
    containerEl: HTMLElement,
    context: WidgetContext<ContinueWritingConfig>,
  ): Promise<void> {
    const token = (this.renderTokens.get(containerEl) ?? 0) + 1;
    this.renderTokens.set(containerEl, token);
    const limit = Math.max(1, Math.min(20, context.config.limit || 8));
    const excluded = context.config.excludedFolders || [];

    const files = context.app.vault
      .getMarkdownFiles()
      .filter((f) => !isPathInFolders(f.path, excluded))
      .sort((a, b) => b.stat.mtime - a.stat.mtime)
      .slice(0, limit);

    if (!files.length) {
      containerEl.empty();
      const empty = containerEl.createDiv({ cls: "omd-empty-state" });
      empty.setText(t("continueEmpty"));
      return;
    }

    const previews = await Promise.all(
      files.map((file) => this.getPreview(file, context)),
    );

    if (!containerEl.isConnected) return;
    if (this.renderTokens.get(containerEl) !== token) return;

    containerEl.empty();
    const scroller = containerEl.createDiv({ cls: "omd-carousel" });
    const now = Date.now();

    files.forEach((file, index) => {
      const card = scroller.createEl("button", {
        type: "button",
        cls: "omd-recent-card omd-touchable",
      });

      const titleRow = card.createDiv({ cls: "omd-recent-card-head" });
      const iconEl = titleRow.createSpan({ cls: "omd-recent-card-icon" });
      setIcon(iconEl, "file-text");
      titleRow.createSpan({
        cls: "omd-recent-card-title",
        text: file.basename,
      });

      const previewText = previews[index];
      card.createDiv({
        cls: previewText
          ? "omd-recent-card-preview"
          : "omd-recent-card-preview is-empty",
        text: previewText || t("continueEmptyNote"),
      });

      const footer = card.createDiv({ cls: "omd-recent-card-footer" });
      footer.createSpan({
        cls: "omd-recent-card-time",
        text: formatRelativeTime(file.stat.mtime, now),
      });

      if (file.parent && file.parent.path && file.parent.path !== "/") {
        footer.createSpan({
          cls: "omd-recent-card-folder",
          text: file.parent.name,
        });
      }

      card.addEventListener("click", () => {
        void context.app.workspace.getLeaf(false).openFile(file);
      });
    });
  }

  private async getPreview(
    file: TFile,
    context: WidgetContext<ContinueWritingConfig>,
  ): Promise<string> {
    const cached = this.previewCache.get(file.path);
    if (cached && cached.mtime === file.stat.mtime) {
      return cached.preview;
    }

    try {
      const content = await context.app.vault.cachedRead(file);
      const preview = extractPlainPreview(content, 160);
      this.previewCache.set(file.path, {
        mtime: file.stat.mtime,
        preview,
      });
      return preview;
    } catch {
      return "";
    }
  }
}
