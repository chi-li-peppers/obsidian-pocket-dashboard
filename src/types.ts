export type VaultChangeType = "create" | "modify" | "delete" | "rename" | "metadata";

export interface VaultChangeEvent {
  type: VaultChangeType;
  path: string;
  oldPath?: string;
}

export type QuickCaptureTargetMode = "inbox" | "daily";
export type QuickCaptureEntryFormat = "timestamp" | "checkbox" | "plain";

export interface QuickCaptureConfig {
  targetMode: QuickCaptureTargetMode;
  inboxPath: string;
  dailyFolder: string;
  dailyFormat: string;
  entryFormat: QuickCaptureEntryFormat;
  placeholder: string;
}

export type BentoTileActionType = "note" | "folder" | "command";

export interface BentoTile {
  id: string;
  title: string;
  icon: string;
  actionType: BentoTileActionType;
  target: string;
  showCount: boolean;
}

export interface BentoQuickLaunchConfig {
  columns: 2 | 3;
  tiles: BentoTile[];
}

export interface ContinueWritingConfig {
  limit: number;
  excludedFolders: string[];
}

export type TasksSourceMode = "daily" | "file" | "folder";

export interface InteractiveTasksConfig {
  source: TasksSourceMode;
  sourcePath: string;
  dailyFolder: string;
  dailyFormat: string;
  maxTasks: number;
}

export interface ActivityHeatmapConfig {
  days: number;
}

export interface WidgetInstanceState<TConfig = Record<string, unknown>> {
  id: string;
  enabled: boolean;
  config: TConfig;
}

export type DashboardThemePreset =
  | "apple-native"
  | "linear-minimal"
  | "liquid-glass"
  | "swiss-grid"
  | "warm-editorial"
  | "zero-chrome";

export interface DashboardSettings {
  openOnStartup: boolean;
  replaceNewTab: boolean;
  showGreeting: boolean;
  showBottomDock: boolean;
  themePreset: DashboardThemePreset;
  greetingName: string;
  widgets: WidgetInstanceState[];
}

export const VIEW_TYPE_DASHBOARD = "pocket-dashboard-view";
