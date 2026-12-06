import { App, Notice, setIcon } from "obsidian";
import { t } from "../i18n";
import type { QuickCaptureConfig, QuickCaptureEntryFormat } from "../types";
import {
  resolveQuickCaptureTarget,
  submitQuickCapture,
} from "../widgets/QuickCaptureWidget";
import { BottomSheet } from "./BottomSheet";

// In-memory draft preserved across accidental dismissals (never persisted to data.json)
let savedDraft = "";

export function openQuickCaptureSheet(
  app: App,
  config: QuickCaptureConfig,
  onClose?: () => void,
): BottomSheet {
  const target = resolveQuickCaptureTarget({ app, config }).replace(/\.md$/, "");
  let focusTimer: number | null = null;
  const win = activeWindow;

  const sheet = new BottomSheet({
    title: t("widgetQuickCaptureTitle"),
    subtitle: t("captureSheetSubtitle", { target }),
    onClose: () => {
      if (focusTimer !== null) {
        win.clearTimeout(focusTimer);
        focusTimer = null;
      }
      onClose?.();
    },
  });

  const body = sheet.getBody();
  let activeFormat: QuickCaptureEntryFormat = config.entryFormat;

  const textarea = body.createEl("textarea", {
    cls: "omd-sheet-textarea",
    attr: {
      rows: "3",
      placeholder: config.placeholder || t("capturePlaceholder"),
      enterkeyhint: "enter",
    },
  });

  if (savedDraft) {
    textarea.value = savedDraft;
  }

  textarea.addEventListener("input", () => {
    savedDraft = textarea.value;
  });

  const controlsRow = body.createDiv({ cls: "omd-sheet-capture-controls" });
  const pills = controlsRow.createDiv({ cls: "omd-capture-modes" });

  const formatOptions: Array<{
    id: QuickCaptureEntryFormat;
    label: string;
    icon: string;
  }> = [
    { id: "timestamp", label: t("captureModeNote"), icon: "clock" },
    { id: "checkbox", label: t("captureModeTask"), icon: "check-square" },
    { id: "plain", label: t("captureModePlain"), icon: "align-left" },
  ];

  const buttons = new Map<QuickCaptureEntryFormat, HTMLButtonElement>();
  const syncPills = (): void => {
    for (const [id, btn] of buttons.entries()) {
      btn.toggleClass("is-active", id === activeFormat);
    }
  };

  for (const opt of formatOptions) {
    const btn = pills.createEl("button", {
      type: "button",
      cls: "omd-capture-mode-pill omd-touchable",
    });
    const iconEl = btn.createSpan({ cls: "omd-capture-mode-icon" });
    setIcon(iconEl, opt.icon);
    btn.createSpan({ text: opt.label });
    btn.addEventListener("click", () => {
      activeFormat = opt.id;
      syncPills();
    });
    buttons.set(opt.id, btn);
  }
  syncPills();

  const saveBtn = controlsRow.createEl("button", {
    type: "button",
    cls: "omd-primary-btn omd-touchable",
    text: t("captureSaveBtn"),
  });

  let isSaving = false;
  const doSave = async (): Promise<void> => {
    if (isSaving) return;
    const text = textarea.value.trim();
    if (!text) {
      textarea.focus({ preventScroll: true });
      return;
    }

    isSaving = true;
    saveBtn.disabled = true;
    try {
      const ok = await submitQuickCapture({ app, config }, text, activeFormat);
      if (ok) {
        savedDraft = "";
        sheet.close();
      }
    } catch (err) {
      console.error("[Mobile Dashboard] Quick Capture Sheet error:", err);
      new Notice(t("noticeSaveFailed"));
    } finally {
      isSaving = false;
      saveBtn.disabled = false;
    }
  };

  saveBtn.addEventListener("click", () => void doSave());
  textarea.addEventListener("keydown", (evt) => {
    if ((evt.metaKey || evt.ctrlKey) && evt.key === "Enter") {
      evt.preventDefault();
      void doSave();
    }
  });

  // Delay focus slightly so slide-up animation is smooth on iOS
  focusTimer = win.setTimeout(() => {
    focusTimer = null;
    if (textarea.isConnected) {
      textarea.focus({ preventScroll: true });
    }
  }, 140);

  return sheet;
}
