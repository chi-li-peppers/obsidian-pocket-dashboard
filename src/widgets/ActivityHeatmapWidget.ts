import { formatStreakUnit, t } from "../i18n";
import type { ActivityHeatmapConfig, VaultChangeEvent } from "../types";
import { getLocalDateKey } from "../utils/time";
import { DashboardWidget, type WidgetContext } from "./DashboardWidget";

interface DayBucket {
  key: string;
  date: Date;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export class ActivityHeatmapWidget extends DashboardWidget<ActivityHeatmapConfig> {
  readonly id = "activity-heatmap";
  get title(): string {
    return t("widgetHeatmapTitle");
  }
  readonly icon = "flame";
  get description(): string {
    return t("widgetHeatmapDesc");
  }

  getDefaultConfig(): ActivityHeatmapConfig {
    return {
      days: 28,
    };
  }

  override isAffectedBy(events: VaultChangeEvent[]): boolean {
    return events.some(
      (e) =>
        e.path.endsWith(".md") &&
        (e.type === "create" || e.type === "modify" || e.type === "delete"),
    );
  }

  render(
    containerEl: HTMLElement,
    context: WidgetContext<ActivityHeatmapConfig>,
  ): void {
    containerEl.empty();

    const totalDays = Math.max(7, Math.min(84, context.config.days || 28));
    const { buckets, streak, totalActiveNotes } = this.computeActivity(
      context,
      totalDays,
    );

    const card = containerEl.createDiv({ cls: "omd-heatmap-card" });

    const statsCol = card.createDiv({ cls: "omd-heatmap-stats" });
    const streakRow = statsCol.createDiv({ cls: "omd-heatmap-streak" });
    streakRow.createSpan({
      cls: "omd-heatmap-streak-num",
      text: String(streak),
    });
    streakRow.createSpan({
      cls: "omd-heatmap-streak-unit",
      text: formatStreakUnit(streak),
    });

    statsCol.createDiv({
      cls: "omd-heatmap-sub",
      text: t("heatmapSub", { count: totalActiveNotes, days: totalDays }),
    });

    const svgWrap = card.createDiv({ cls: "omd-heatmap-svg-wrap" });
    svgWrap.appendChild(this.buildSvg(containerEl.doc, buckets));
  }

  private computeActivity(
    context: WidgetContext<ActivityHeatmapConfig>,
    totalDays: number,
  ): { buckets: DayBucket[]; streak: number; totalActiveNotes: number } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const countsByKey = new Map<string, number>();
    const files = context.app.vault.getMarkdownFiles();

    const windowStart = new Date(today);
    windowStart.setDate(windowStart.getDate() - (totalDays - 1));
    const windowStartMs = windowStart.getTime();

    let totalActiveNotes = 0;

    for (const file of files) {
      // Use mtime only: iCloud re-downloads on iOS can reset ctime and create phantom activity.
      const mtime = file.stat.mtime;
      if (mtime < windowStartMs) continue;

      const key = getLocalDateKey(new Date(mtime));
      totalActiveNotes++;
      countsByKey.set(key, (countsByKey.get(key) ?? 0) + 1);
    }

    const buckets: DayBucket[] = [];
    let maxCount = 0;

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = getLocalDateKey(d);
      const count = countsByKey.get(key) ?? 0;
      if (count > maxCount) maxCount = count;
      buckets.push({ key, date: d, count, level: 0 });
    }

    for (const bucket of buckets) {
      if (bucket.count === 0) {
        bucket.level = 0;
      } else if (maxCount <= 1) {
        bucket.level = 2;
      } else {
        const ratio = bucket.count / maxCount;
        if (ratio <= 0.25) bucket.level = 1;
        else if (ratio <= 0.5) bucket.level = 2;
        else if (ratio <= 0.75) bucket.level = 3;
        else bucket.level = 4;
      }
    }

    // Streak: consecutive active days ending today (or yesterday if today has 0 so far)
    let streak = 0;
    let idx = buckets.length - 1;
    if (idx >= 0 && buckets[idx].count === 0) {
      idx--;
    }
    while (idx >= 0 && buckets[idx].count > 0) {
      streak++;
      idx--;
    }

    return { buckets, streak, totalActiveNotes };
  }

  private buildSvg(doc: Document, buckets: DayBucket[]): SVGSVGElement {
    const cols = 7;
    const rows = Math.ceil(buckets.length / cols);
    const cellSize = 14;
    const gap = 4;
    const width = cols * cellSize + (cols - 1) * gap;
    const height = rows * cellSize + (rows - 1) * gap;

    const svg = doc.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("class", "omd-heatmap-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("heatmapAria"));

    buckets.forEach((bucket, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const x = col * (cellSize + gap);
      const y = row * (cellSize + gap);

      const rect = doc.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(cellSize));
      rect.setAttribute("height", String(cellSize));
      rect.setAttribute("rx", "3.5");
      rect.setAttribute("ry", "3.5");
      rect.setAttribute("class", `omd-heatmap-cell omd-heat-lvl-${bucket.level}`);

      const title = doc.createElementNS(SVG_NS, "title");
      title.textContent = `${bucket.key}: ${bucket.count}`;
      rect.appendChild(title);

      svg.appendChild(rect);
    });

    return svg;
  }
}
