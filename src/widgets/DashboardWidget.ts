import type { App } from "obsidian";
import type { VaultChangeEvent } from "../types";

export interface WidgetContext<TConfig = Record<string, unknown>> {
  app: App;
  config: TConfig;
  requestRefresh: () => void;
  updateConfig: (patch: Partial<TConfig>) => void;
}

export abstract class DashboardWidget<TConfig = Record<string, unknown>> {
  abstract readonly id: string;
  abstract readonly title: string;
  abstract readonly icon: string;
  abstract readonly description: string;

  /**
   * Whether the widget renders its own header or should use the standard section header.
   */
  readonly showSectionHeader: boolean = true;

  abstract getDefaultConfig(): TConfig;

  abstract render(
    containerEl: HTMLElement,
    context: WidgetContext<TConfig>,
  ): void | Promise<void>;

  /**
   * Determines if this widget needs to re-render after a debounced batch of vault/metadata events.
   */
  isAffectedBy(
    _events: VaultChangeEvent[],
    _config: TConfig,
    _app: App,
  ): boolean {
    return false;
  }

  destroy?(): void;
}
