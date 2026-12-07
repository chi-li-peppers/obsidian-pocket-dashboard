import { App, TFile, TFolder, moment, normalizePath } from "obsidian";
import { getLocalDateKey } from "./time";

interface DailyNotesOptions {
  folder?: string;
  format?: string;
  template?: string;
}

interface InternalPluginsAPI {
  getPluginById?(id: string): {
    enabled?: boolean;
    instance?: {
      options?: DailyNotesOptions;
      openGlobalSearch?(query: string): void;
    };
  } | null;
}

interface CommandsAPI {
  executeCommandById?(commandId: string): boolean;
}

interface InternalApp extends App {
  internalPlugins?: InternalPluginsAPI;
  commands?: CommandsAPI;
}

// Per-path sequential promise queue to prevent concurrent create/process races
const writeQueues = new Map<string, Promise<unknown>>();

function enqueuePathWrite<T>(path: string, task: () => Promise<T>): Promise<T> {
  const previous = writeQueues.get(path) ?? Promise.resolve();
  const next = previous.then(task, task);
  const cleanup = next.then(
    () => {
      if (writeQueues.get(path) === cleanup) {
        writeQueues.delete(path);
      }
    },
    () => {
      if (writeQueues.get(path) === cleanup) {
        writeQueues.delete(path);
      }
    },
  );
  writeQueues.set(path, cleanup);
  return next;
}

function getDailyNotesOptions(app: App): DailyNotesOptions | undefined {
  try {
    const internalApp = app as InternalApp;
    const dailyPlugin = internalApp.internalPlugins?.getPluginById?.("daily-notes");
    return dailyPlugin?.enabled ? dailyPlugin.instance?.options : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeMarkdownPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return "Inbox.md";
  const normalized = normalizePath(trimmed);
  return normalized.endsWith(".md") ? normalized : `${normalized}.md`;
}

interface MomentInstance {
  format(pattern: string): string;
}

type MomentFactory = (input: Date) => MomentInstance;

function formatWithMoment(date: Date, pattern: string): string {
  const factory = moment as unknown as MomentFactory;
  return factory(date).format(pattern);
}

export function resolveDailyNotePath(
  app: App,
  fallbackFolder: string,
  fallbackFormat: string,
  date: Date = new Date(),
): string {
  const options = getDailyNotesOptions(app);
  const folder = (options?.folder ?? fallbackFolder ?? "").trim();
  const format =
    (options?.format ?? fallbackFormat ?? "YYYY-MM-DD").trim() || "YYYY-MM-DD";
  const fileName = formatWithMoment(date, format);
  const fullPath = folder ? `${folder}/${fileName}` : fileName;

  return normalizeMarkdownPath(fullPath);
}

async function readDailyTemplateContent(app: App): Promise<string> {
  const options = getDailyNotesOptions(app);
  const rawTemplate = options?.template?.trim();
  if (!rawTemplate) return "";

  try {
    const templatePath = normalizeMarkdownPath(rawTemplate);
    const file = app.vault.getAbstractFileByPath(templatePath);
    if (file instanceof TFile) {
      return await app.vault.cachedRead(file);
    }
  } catch {
    // Ignore template read errors and fall back to empty initial content
  }
  return "";
}

export async function ensureFolderExists(
  app: App,
  folderPath: string,
): Promise<void> {
  const normalized = normalizePath(folderPath).replace(/^\/+|\/+$/g, "");
  if (!normalized) return;

  const parts = normalized.split("/");
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    const existing = app.vault.getAbstractFileByPath(current);
    if (existing instanceof TFolder) continue;
    if (existing instanceof TFile) {
      throw new Error(`Cannot create folder "${current}": a file exists at this path.`);
    }

    try {
      await app.vault.createFolder(current);
    } catch (err) {
      // Handle race where folder was created concurrently (e.g., iCloud sync)
      const rechecked = app.vault.getAbstractFileByPath(current);
      if (rechecked instanceof TFolder) {
        continue;
      }
      throw err;
    }
  }
}

function appendLineToContent(content: string, line: string): string {
  if (!content.trim()) {
    return `${line}\n`;
  }
  const separator = content.endsWith("\n") ? "" : "\n";
  return `${content}${separator}${line}\n`;
}

export interface AppendOptions {
  useDailyTemplate?: boolean;
}

/**
 * iCloud-safe atomic append:
 * - Serializes concurrent writes to the same path via a per-path promise queue.
 * - Creates missing files in a single app.vault.create() call (with optional Daily Note template).
 * - Modifies existing files strictly via atomic app.vault.process().
 * - Recovers from concurrent creation ("already exists") races.
 */
export async function appendToFileSafe(
  app: App,
  filePath: string,
  line: string,
  options: AppendOptions = {},
): Promise<TFile> {
  const normalized = normalizeMarkdownPath(filePath);

  return await enqueuePathWrite(normalized, async () => {
    const existing = app.vault.getAbstractFileByPath(normalized);
    if (existing instanceof TFolder) {
      throw new Error(`Target path "${normalized}" is a folder, not a Markdown file.`);
    }

    if (existing instanceof TFile) {
      await app.vault.process(existing, (content) =>
        appendLineToContent(content, line),
      );
      return existing;
    }

    const lastSlash = normalized.lastIndexOf("/");
    if (lastSlash > 0) {
      await ensureFolderExists(app, normalized.slice(0, lastSlash));
    }

    const templateContent = options.useDailyTemplate
      ? await readDailyTemplateContent(app)
      : "";
    const initialContent = appendLineToContent(templateContent, line);

    try {
      return await app.vault.create(normalized, initialContent);
    } catch (err) {
      const rechecked = app.vault.getAbstractFileByPath(normalized);
      if (rechecked instanceof TFolder) {
        throw new Error(`Target path "${normalized}" is a folder, not a Markdown file.`);
      }
      if (rechecked instanceof TFile) {
        await app.vault.process(rechecked, (content) =>
          appendLineToContent(content, line),
        );
        return rechecked;
      }
      throw err;
    }
  });
}

export function executeObsidianCommand(app: App, commandId: string): boolean {
  try {
    const internalApp = app as InternalApp;
    return Boolean(internalApp.commands?.executeCommandById?.(commandId));
  } catch {
    return false;
  }
}

export function openFolderInSearch(app: App, folderPath: string): void {
  const normalized = normalizePath(folderPath.trim()).replace(/^\/+|\/+$/g, "");
  try {
    const internalApp = app as InternalApp;
    const searchPlugin =
      internalApp.internalPlugins?.getPluginById?.("global-search");

    if (searchPlugin?.instance?.openGlobalSearch) {
      const query = normalized ? `path:"${normalized}"` : "";
      searchPlugin.instance.openGlobalSearch(query);
      return;
    }
  } catch {
    // Fall through to command fallback
  }

  executeObsidianCommand(app, "global-search:open");
}

export function countMarkdownFilesInFolder(app: App, folderPath: string): number {
  const normalized = normalizePath(folderPath.trim()).replace(/^\/+|\/+$/g, "");
  const files = app.vault.getMarkdownFiles();
  if (!normalized) return files.length;

  const prefix = `${normalized}/`;
  let count = 0;
  for (const file of files) {
    if (file.path.startsWith(prefix)) {
      count++;
    }
  }
  return count;
}

export function extractPlainPreview(markdown: string, maxChars = 160): string {
  let text = markdown;

  // Strip YAML frontmatter
  if (text.startsWith("---")) {
    const endIdx = text.indexOf("\n---", 3);
    if (endIdx !== -1) {
      text = text.slice(endIdx + 4);
    }
  }

  // Strip fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, " ");

  // Strip headings, blockquotes, task checkboxes, list markers
  text = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "");

  // Clean links and inline formatting
  text = text
    .replace(/!\[\[[^\]]+\]\]/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars).trimEnd()}…`;
}

export function isPathInFolders(filePath: string, folders: string[]): boolean {
  if (!folders.length) return false;
  for (const raw of folders) {
    const folder = normalizePath(raw.trim()).replace(/^\/+|\/+$/g, "");
    if (!folder) continue;
    if (filePath === folder || filePath.startsWith(`${folder}/`)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes consecutive active days (mtime-only for iCloud safety) ending today or yesterday.
 */
export function computeCurrentStreak(app: App, lookbackDays = 60): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const windowStart = new Date(today);
  windowStart.setDate(windowStart.getDate() - (lookbackDays - 1));
  const windowStartMs = windowStart.getTime();

  const activeDays = new Set<string>();
  for (const file of app.vault.getMarkdownFiles()) {
    if (file.stat.mtime >= windowStartMs) {
      activeDays.add(getLocalDateKey(new Date(file.stat.mtime)));
    }
  }

  let streak = 0;
  const cursor = new Date(today);
  if (!activeDays.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(getLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
