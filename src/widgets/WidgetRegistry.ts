import type { DashboardWidget } from "./DashboardWidget";

export class WidgetRegistry {
  private readonly widgets = new Map<string, DashboardWidget<unknown>>();

  register<TConfig>(widget: DashboardWidget<TConfig>): void {
    this.widgets.set(widget.id, widget as DashboardWidget<unknown>);
  }

  get(id: string): DashboardWidget<unknown> | undefined {
    return this.widgets.get(id);
  }

  getAll(): DashboardWidget<unknown>[] {
    return Array.from(this.widgets.values());
  }
}
