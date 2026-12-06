import { Notice, setIcon } from "obsidian";
import { t } from "../i18n";
import type { QuickCaptureConfig, QuickCaptureEntryFormat } from "../types";
import { formatTimeHHMM } from "../utils/time";
import {
  appendToFileSafe,
  normalizeMarkdownPath,
  resolveDailyNotePath,
} from "../utils/vault";
import { DashboardWidget, type WidgetContext } from "./DashboardWidget";

export function formatQuickCaptureEntry(
  rawText: string,
  format: QuickCaptureEntryFormat,
  date: Date = new Date(),
): string {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const lines = normalized.split("\n");
  const rest =
    lines.length > 1
      ? "\n" + lines.slice(1).map((l) => (l.length ? `  ${l}` : "")).join("\n")
      : "";

  switch (format) {
    case "checkbox":
      return `- [ ] ${lines[0]}${rest}`;
    case "timestamp":
      return `- ${formatTimeHHMM(date)} ${lines[0]}${rest}`;
    case "plain":
    default:
      return normalized;
  }
}

export function resolveQuickCaptureTarget(
  context: Pick<WidgetContext<QuickCaptureConfig>, "app" | "config">,
): string {
  if (context.config.targetMode === "daily") {
    return resolveDailyNotePath(
      context.app,
      context.config.dailyFolder,
      context.config.dailyFormat,
    );
  }
  return normalizeMarkdownPath(context.config.inboxPath || "Inbox.md");
}

export async function submitQuickCapture(
  context: Pick<WidgetContext<QuickCaptureConfig>, "app" | "config">,
  rawText: string,
  formatOverride?: QuickCaptureEntryFormat,
): Promise<boolean> {
  const text = rawText.trim();
  if (!text) return false;

  const targetPath = resolveQuickCaptureTarget(context);
  const entry = formatQuickCaptureEntry(
    text,
    formatOverride ?? context.config.entryFormat,
  );

  await appendToFileSafe(context.app, targetPath, entry, {
    useDailyTemplate: context.config.targetMode === "daily",
  });
  new Notice(t("noticeSaved"));
  return true;
}

export class QuickCaptureWidget extends DashboardWidget<QuickCaptureConfig> {
  readonly id = "quick-capture";
  get title(): string {
    return t("widgetQuickCaptureTitle");
  }
  readonly icon = "zap";
  get description(): string {
    return t("widgetQuickCaptureDesc");
  }
  override readonly showSectionHeader = false;

  getDefaultConfig(): QuickCaptureConfig {
    return {
      targetMode: "inbox",
      inboxPath: "Inbox.md",
      dailyFolder: "",
      dailyFormat: "YYYY-MM-DD",
      entryFormat: "timestamp",
      placeholder: "",
    };
  }

  render(containerEl: HTMLElement, context: WidgetContext<QuickCaptureConfig>): void {
    containerEl.empty();

    const card = containerEl.createDiv({ cls: "omd-capture-card" });

    let activeFormat: QuickCaptureEntryFormat = context.config.entryFormat;

    const topRow = card.createDiv({ cls: "omd-capture-row" });

    const input = topRow.createEl("input", {
      type: "text",
      cls: "omd-capture-input",
      attr: {
        placeholder: context.config.placeholder || t("capturePlaceholder"),
        enterkeyhint: "send",
        autocomplete: "off",
      },
    });

    const submitBtn = topRow.createEl("button", {
      type: "button",
      cls: "omd-capture-send omd-touchable",
      attr: {
        "aria-label": t("captureSaveAria"),
      },
    });
    setIcon(submitBtn, "arrow-up");

    const metaRow = card.createDiv({ cls: "omd-capture-meta" });

    const targetLabel = metaRow.createDiv({ cls: "omd-capture-target" });
    const targetIcon = targetLabel.createSpan({ cls: "omd-capture-target-icon" });
    setIcon(targetIcon, context.config.targetMode === "daily" ? "calendar" : "inbox");
    const targetPath = resolveQuickCaptureTarget(context);
    const shortTarget = targetPath.replace(/\.md$/, "");
    targetLabel.createSpan({ text: shortTarget });

    const modeGroup = metaRow.createDiv({ cls: "omd-capture-modes" });
    const modes: Array<{ id: QuickCaptureEntryFormat; label: string; icon: string }> = [
      { id: "timestamp", label: t("captureModeNote"), icon: "clock" },
      { id: "checkbox", label: t("captureModeTask"), icon: "check-square" },
      { id: "plain", label: t("captureModePlain"), icon: "align-left" },
    ];

    const modeButtons = new Map<QuickCaptureEntryFormat, HTMLButtonElement>();
    const syncModeUI = (): void => {
      for (const [modeId, btn] of modeButtons.entries()) {
        btn.toggleClass("is-active", modeId === activeFormat);
      }
    };

    for (const mode of modes) {
      const btn = modeGroup.createEl("button", {
        type: "button",
        cls: "omd-capture-mode-pill omd-touchable",
      });
      const iconSpan = btn.createSpan({ cls: "omd-capture-mode-icon" });
      setIcon(iconSpan, mode.icon);
      btn.createSpan({ text: mode.label });
      btn.addEventListener("click", () => {
        activeFormat = mode.id;
        syncModeUI();
      });
      modeButtons.set(mode.id, btn);
    }
    syncModeUI();

    let isSubmitting = false;
    const handleSubmit = async (): Promise<void> => {
      if (isSubmitting) return;
      const value = input.value.trim();
      if (!value) {
        input.focus();
        return;
      }

      isSubmitting = true;
      submitBtn.disabled = true;
      submitBtn.addClass("is-sending");
      try {
        const ok = await submitQuickCapture(context, value, activeFormat);
        if (ok) {
          input.value = "";
          submitBtn.toggleClass("has-value", false);
        }
      } catch (err) {
        console.error("[Mobile Dashboard] Quick Capture error:", err);
        new Notice(t("noticeSaveFailed"));
      } finally {
        isSubmitting = false;
        submitBtn.disabled = false;
        submitBtn.removeClass("is-sending");
      }
    };

    input.addEventListener("input", () => {
      submitBtn.toggleClass("has-value", input.value.trim().length > 0);
    });

    input.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" && !evt.isComposing) {
        evt.preventDefault();
        void handleSubmit();
      }
    });

    submitBtn.addEventListener("click", () => {
      void handleSubmit();
    });
  }
}
