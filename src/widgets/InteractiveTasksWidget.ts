import { App, Notice, TFile, normalizePath, setIcon } from "obsidian";
import { t } from "../i18n";
import type { InteractiveTasksConfig, VaultChangeEvent } from "../types";
import { normalizeMarkdownPath, resolveDailyNotePath } from "../utils/vault";
import { DashboardWidget, type WidgetContext } from "./DashboardWidget";

interface TaskItem {
  file: TFile;
  lineIndex: number;
  rawLine: string;
  displayText: string;
}

export type TaskCompleteStatus = "updated" | "not_found" | "ambiguous" | "error";

const UNCHECKED_TASK_RE = /^(\s*[-*+]\s+)\[ \](\s+.*)$/;

function cleanTaskDisplay(text: string): string {
  return text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .trim();
}

export function updateTaskLineInContent(
  data: string,
  lineIndex: number,
  rawLine: string,
): { status: Exclude<TaskCompleteStatus, "error">; content: string } {
  const lineEnding = data.includes("\r\n") ? "\r\n" : "\n";
  const lines = data.split(/\r?\n/);

  let targetIdx = -1;
  if (lines[lineIndex] === rawLine) {
    targetIdx = lineIndex;
  } else {
    const matchingIndices: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i] === rawLine) {
        matchingIndices.push(i);
      }
    }
    if (matchingIndices.length === 1) {
      targetIdx = matchingIndices[0];
    } else if (matchingIndices.length > 1) {
      return { status: "ambiguous", content: data };
    }
  }

  if (targetIdx === -1) {
    return { status: "not_found", content: data };
  }

  const updatedLine = lines[targetIdx].replace(UNCHECKED_TASK_RE, "$1[x]$2");
  if (updatedLine === lines[targetIdx]) {
    return { status: "not_found", content: data };
  }

  lines[targetIdx] = updatedLine;
  return { status: "updated", content: lines.join(lineEnding) };
}

function pathTouchesFolder(path: string | undefined, folder: string): boolean {
  if (!path || !folder) return false;
  return (
    path === folder ||
    path.startsWith(`${folder}/`) ||
    folder.startsWith(`${path}/`)
  );
}

export class InteractiveTasksWidget extends DashboardWidget<InteractiveTasksConfig> {
  readonly id = "interactive-tasks";
  get title(): string {
    return t("widgetTasksTitle");
  }
  readonly icon = "check-circle-2";
  get description(): string {
    return t("widgetTasksDesc");
  }

  private renderTokens = new WeakMap<HTMLElement, number>();
  private activeCompletions = new WeakMap<HTMLElement, number>();
  private deferredRefresh = new WeakSet<HTMLElement>();

  getDefaultConfig(): InteractiveTasksConfig {
    return {
      source: "daily",
      sourcePath: "Inbox.md",
      dailyFolder: "",
      dailyFormat: "YYYY-MM-DD",
      maxTasks: 10,
    };
  }

  override isAffectedBy(
    events: VaultChangeEvent[],
    config: InteractiveTasksConfig,
    app: App,
  ): boolean {
    // Ignore "modify" to prevent double re-render (metadataCache "changed" follows modify)
    const relevant = events.filter((e) => e.type !== "modify");
    if (!relevant.length) return false;

    if (config.source === "daily") {
      const dailyPath = resolveDailyNotePath(
        app,
        config.dailyFolder,
        config.dailyFormat,
      );
      return relevant.some(
        (e) => e.path === dailyPath || e.oldPath === dailyPath,
      );
    }

    if (config.source === "file") {
      const target = normalizeMarkdownPath(config.sourcePath || "Inbox.md");
      return relevant.some((e) => e.path === target || e.oldPath === target);
    }

    const folder = normalizePath(config.sourcePath.trim()).replace(
      /^\/+|\/+$/g,
      "",
    );
    if (!folder) return false;

    return relevant.some(
      (e) =>
        pathTouchesFolder(e.path, folder) ||
        pathTouchesFolder(e.oldPath, folder),
    );
  }

  async render(
    containerEl: HTMLElement,
    context: WidgetContext<InteractiveTasksConfig>,
  ): Promise<void> {
    if ((this.activeCompletions.get(containerEl) ?? 0) > 0) {
      this.deferredRefresh.add(containerEl);
      return;
    }

    const token = (this.renderTokens.get(containerEl) ?? 0) + 1;
    this.renderTokens.set(containerEl, token);

    if (
      context.config.source === "folder" &&
      !context.config.sourcePath.trim()
    ) {
      containerEl.empty();
      const empty = containerEl.createDiv({
        cls: "omd-empty-state omd-tasks-empty",
      });
      empty.setText(t("tasksSelectFolder"));
      return;
    }

    const tasks = await this.collectTasks(context);

    if (!containerEl.isConnected) return;
    if (this.renderTokens.get(containerEl) !== token) return;
    if ((this.activeCompletions.get(containerEl) ?? 0) > 0) {
      this.deferredRefresh.add(containerEl);
      return;
    }

    containerEl.empty();

    if (!tasks.length) {
      const empty = containerEl.createDiv({
        cls: "omd-empty-state omd-tasks-empty",
      });
      const iconEl = empty.createSpan({ cls: "omd-empty-icon" });
      setIcon(iconEl, "check");
      empty.createSpan({ text: t("tasksAllDone") });
      return;
    }

    const list = containerEl.createDiv({ cls: "omd-tasks-list" });
    const showSourceBadge = context.config.source === "folder";
    const win = containerEl.win;

    for (const task of tasks) {
      const row = list.createDiv({ cls: "omd-task-row" });

      const checkboxBtn = row.createEl("button", {
        type: "button",
        cls: "omd-task-checkbox omd-touchable",
        attr: {
          "aria-label": t("tasksCompleteAria", { text: task.displayText }),
          role: "checkbox",
          "aria-checked": "false",
        },
      });
      const checkCircle = checkboxBtn.createSpan({ cls: "omd-task-circle" });
      setIcon(checkCircle, "check");

      const contentBtn = row.createEl("button", {
        type: "button",
        cls: "omd-task-content omd-touchable",
      });

      contentBtn.createSpan({
        cls: "omd-task-text",
        text: task.displayText,
      });

      if (showSourceBadge) {
        contentBtn.createSpan({
          cls: "omd-task-source",
          text: task.file.basename,
        });
      }

      let isCompleting = false;
      checkboxBtn.addEventListener("click", (evt) => {
        evt.stopPropagation();
        if (isCompleting) return;
        isCompleting = true;
        this.activeCompletions.set(
          containerEl,
          (this.activeCompletions.get(containerEl) ?? 0) + 1,
        );
        checkboxBtn.setAttr("aria-checked", "true");
        row.addClass("is-completing");

        const finishCompletion = (needsRefresh: boolean): void => {
          const remaining = Math.max(
            0,
            (this.activeCompletions.get(containerEl) ?? 1) - 1,
          );
          this.activeCompletions.set(containerEl, remaining);
          if (
            remaining === 0 &&
            (needsRefresh || this.deferredRefresh.has(containerEl))
          ) {
            this.deferredRefresh.delete(containerEl);
            context.requestRefresh();
          }
        };

        void this.completeTask(task, context).then((status) => {
          if (status === "updated") {
            win.setTimeout(() => {
              row.remove();
              finishCompletion(!list.children.length);
            }, 260);
            return;
          }

          if (status === "not_found") {
            // Task was already completed/removed elsewhere (e.g. synced via iCloud)
            win.setTimeout(() => {
              row.remove();
              finishCompletion(true);
            }, 180);
            return;
          }

          if (status === "ambiguous") {
            new Notice(t("noticeTaskAmbiguous"));
            isCompleting = false;
            checkboxBtn.setAttr("aria-checked", "false");
            row.removeClass("is-completing");
            finishCompletion(true);
            return;
          }

          // status === "error"
          isCompleting = false;
          checkboxBtn.setAttr("aria-checked", "false");
          row.removeClass("is-completing");
          finishCompletion(false);
        });
      });

      contentBtn.addEventListener("click", () => {
        void context.app.workspace.getLeaf(false).openFile(task.file, {
          eState: { line: task.lineIndex },
        });
      });
    }
  }

  private async collectTasks(
    context: WidgetContext<InteractiveTasksConfig>,
  ): Promise<TaskItem[]> {
    const { app, config } = context;
    const maxTasks = Math.max(1, Math.min(50, config.maxTasks || 10));
    const files: TFile[] = [];

    if (config.source === "daily") {
      const dailyPath = resolveDailyNotePath(
        app,
        config.dailyFolder,
        config.dailyFormat,
      );
      const file = app.vault.getAbstractFileByPath(dailyPath);
      if (file instanceof TFile) files.push(file);
    } else if (config.source === "file") {
      const filePath = normalizeMarkdownPath(config.sourcePath || "Inbox.md");
      const file = app.vault.getAbstractFileByPath(filePath);
      if (file instanceof TFile) files.push(file);
    } else {
      const folder = normalizePath(config.sourcePath.trim()).replace(
        /^\/+|\/+$/g,
        "",
      );
      if (!folder) return [];

      const prefix = `${folder}/`;
      const matching = app.vault
        .getMarkdownFiles()
        .filter((f) => {
          if (!f.path.startsWith(prefix)) return false;
          const cache = app.metadataCache.getFileCache(f);
          return Boolean(cache?.listItems?.some((item) => item.task === " "));
        })
        .sort((a, b) => b.stat.mtime - a.stat.mtime);
      files.push(...matching);
    }

    const items: TaskItem[] = [];

    for (const file of files) {
      if (items.length >= maxTasks) break;
      let content: string;
      try {
        content = await app.vault.cachedRead(file);
      } catch {
        continue;
      }

      const lines = content.split(/\r?\n/);
      let inCodeBlock = false;
      let fenceMarker = "";
      let startLine = 0;

      // Skip YAML frontmatter
      if (lines.length > 0 && lines[0].trim() === "---") {
        for (let f = 1; f < lines.length; f++) {
          if (lines[f].trim() === "---") {
            startLine = f + 1;
            break;
          }
        }
      }

      for (let i = startLine; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trimStart();
        if (
          !inCodeBlock &&
          (trimmed.startsWith("```") || trimmed.startsWith("~~~"))
        ) {
          inCodeBlock = true;
          fenceMarker = trimmed.slice(0, 3);
          continue;
        }
        if (inCodeBlock) {
          if (trimmed.startsWith(fenceMarker)) {
            inCodeBlock = false;
            fenceMarker = "";
          }
          continue;
        }

        const match = UNCHECKED_TASK_RE.exec(line);
        if (!match) continue;

        const displayText = cleanTaskDisplay(match[2]);
        if (!displayText) continue;

        items.push({
          file,
          lineIndex: i,
          rawLine: line,
          displayText,
        });

        if (items.length >= maxTasks) break;
      }
    }

    return items;
  }

  /**
   * iCloud-safe atomic checkbox update via app.vault.process().
   */
  private async completeTask(
    task: TaskItem,
    context: WidgetContext<InteractiveTasksConfig>,
  ): Promise<TaskCompleteStatus> {
    let status: TaskCompleteStatus = "not_found";
    try {
      await context.app.vault.process(task.file, (data) => {
        const res = updateTaskLineInContent(data, task.lineIndex, task.rawLine);
        status = res.status;
        return res.content;
      });
    } catch (err) {
      console.error("[Mobile Dashboard] Task complete error:", err);
      new Notice(t("noticeTaskUpdateFailed"));
      return "error";
    }

    return status;
  }
}
