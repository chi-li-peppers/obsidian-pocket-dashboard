import { Platform, setIcon } from "obsidian";
import { t } from "../i18n";

export interface BottomSheetOptions {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  canDismiss?: () => boolean;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isTextInputElement(el: HTMLElement): boolean {
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

/**
 * Native iOS-style Bottom Sheet on mobile (slide-up with swipe-to-dismiss & visualViewport keyboard support),
 * cleanly adapted to a centered floating sheet on desktop.
 */
export class BottomSheet {
  private static activeSheets = new Set<BottomSheet>();

  static closeAll(immediate = false): void {
    for (const sheet of Array.from(BottomSheet.activeSheets)) {
      sheet.close(immediate);
    }
  }

  protected overlayEl: HTMLElement;
  protected sheetEl: HTMLElement;
  protected bodyEl: HTMLElement;
  private doc: Document;
  private win: Window;
  private isClosing = false;
  private isFinalized = false;
  private closeTimer: number | null = null;
  private onCloseCb?: () => void;
  private canDismissCb?: () => boolean;
  private previouslyFocusedEl: HTMLElement | null = null;
  private keydownHandler: (evt: KeyboardEvent) => void;
  private viewportHandler: (() => void) | null = null;

  constructor(options: BottomSheetOptions) {
    this.doc = activeDocument;
    this.win = activeWindow;
    this.onCloseCb = options.onClose;
    this.canDismissCb = options.canDismiss;
    this.previouslyFocusedEl =
      this.doc.activeElement instanceof HTMLElement
        ? this.doc.activeElement
        : null;

    BottomSheet.activeSheets.add(this);
    this.doc.body.addClass("omd-sheet-body-lock");

    this.overlayEl = this.doc.body.createDiv({
      cls: Platform.isMobile
        ? "omd-sheet-overlay is-mobile"
        : "omd-sheet-overlay is-desktop",
    });

    this.sheetEl = this.overlayEl.createDiv({
      cls: "omd-sheet",
      attr: {
        role: "dialog",
        "aria-modal": "true",
        "aria-label": options.title,
      },
    });

    // Drag handle (visible on mobile)
    const handleWrap = this.sheetEl.createDiv({ cls: "omd-sheet-handle-wrap" });
    handleWrap.createDiv({ cls: "omd-sheet-handle" });

    // Header
    const header = this.sheetEl.createDiv({ cls: "omd-sheet-header" });
    const titleCol = header.createDiv({ cls: "omd-sheet-title-col" });
    titleCol.createDiv({ cls: "omd-sheet-title", text: options.title });
    if (options.subtitle) {
      titleCol.createDiv({ cls: "omd-sheet-subtitle", text: options.subtitle });
    }

    const closeBtn = header.createEl("button", {
      type: "button",
      cls: "omd-sheet-close omd-touchable",
      attr: { "aria-label": t("sheetCloseAria") },
    });
    setIcon(closeBtn, "x");
    closeBtn.addEventListener("click", () => this.close());

    // Scrollable body
    this.bodyEl = this.sheetEl.createDiv({ cls: "omd-sheet-body" });

    // Backdrop click
    this.overlayEl.addEventListener("click", (evt) => {
      if (evt.target === this.overlayEl && this.canDismiss()) {
        this.close();
      }
    });

    // Escape key & Tab focus-trap
    this.keydownHandler = (evt: KeyboardEvent) => {
      if (evt.key === "Escape") {
        evt.preventDefault();
        if (this.canDismiss()) {
          this.close();
        }
        return;
      }

      if (evt.key === "Tab") {
        const focusables = Array.from(
          this.sheetEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);

        if (!focusables.length) {
          evt.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = this.doc.activeElement;

        if (evt.shiftKey) {
          if (active === first || !this.sheetEl.contains(active)) {
            evt.preventDefault();
            last.focus();
          }
        } else if (active === last || !this.sheetEl.contains(active)) {
          evt.preventDefault();
          first.focus();
        }
      }
    };
    this.win.addEventListener("keydown", this.keydownHandler);

    // Swipe-down-to-dismiss & visualViewport keyboard adjustment on mobile
    if (Platform.isMobile) {
      this.attachSwipeToDismiss(handleWrap);
      this.attachSwipeToDismiss(header);
      this.attachVisualViewport();
    }

    // Trigger entrance animation
    this.win.requestAnimationFrame(() => {
      if (!this.isClosing && !this.isFinalized) {
        this.overlayEl.addClass("is-open");
      }
    });
  }

  getBody(): HTMLElement {
    return this.bodyEl;
  }

  private canDismiss(): boolean {
    return this.canDismissCb ? this.canDismissCb() : true;
  }

  close(immediate = false): void {
    if (this.isFinalized) return;

    if (immediate) {
      if (this.closeTimer !== null) {
        this.win.clearTimeout(this.closeTimer);
        this.closeTimer = null;
      }
      this.isClosing = true;
      this.finalize(false);
      return;
    }

    if (this.isClosing) return;
    this.isClosing = true;
    this.removeGlobalListeners();

    this.overlayEl.removeClass("is-open");
    this.overlayEl.addClass("is-closing");
    this.closeTimer = this.win.setTimeout(() => {
      this.closeTimer = null;
      this.finalize(true);
    }, 240);
  }

  private removeGlobalListeners(): void {
    this.win.removeEventListener("keydown", this.keydownHandler);
    if (this.viewportHandler && this.win.visualViewport) {
      this.win.visualViewport.removeEventListener(
        "resize",
        this.viewportHandler,
      );
      this.win.visualViewport.removeEventListener(
        "scroll",
        this.viewportHandler,
      );
      this.viewportHandler = null;
    }
  }

  private finalize(restoreFocus: boolean): void {
    if (this.isFinalized) return;
    this.isFinalized = true;

    if (this.closeTimer !== null) {
      this.win.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    this.removeGlobalListeners();
    this.overlayEl.remove();

    BottomSheet.activeSheets.delete(this);
    if (BottomSheet.activeSheets.size === 0) {
      this.doc.body.removeClass("omd-sheet-body-lock");
    }

    if (
      restoreFocus &&
      this.previouslyFocusedEl &&
      this.doc.body.contains(this.previouslyFocusedEl) &&
      !(Platform.isMobile && isTextInputElement(this.previouslyFocusedEl))
    ) {
      this.previouslyFocusedEl.focus();
    }

    this.onCloseCb?.();
  }

  private attachVisualViewport(): void {
    const vv = this.win.visualViewport;
    if (!vv) return;

    const syncViewport = (): void => {
      if (this.isFinalized) return;
      const keyboardOffset = Math.max(
        0,
        this.win.innerHeight - vv.height - vv.offsetTop,
      );
      const maxSheetHeight = Math.max(220, Math.floor(vv.height * 0.9));
      this.overlayEl.setCssProps({
        "--omd-keyboard-offset": `${keyboardOffset}px`,
      });
      this.sheetEl.setCssProps({
        "--omd-sheet-max-h": `${maxSheetHeight}px`,
      });
    };

    this.viewportHandler = syncViewport;
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    syncViewport();
  }

  private attachSwipeToDismiss(dragZone: HTMLElement): void {
    let startY = 0;
    let deltaY = 0;
    let dragging = false;

    dragZone.addEventListener(
      "touchstart",
      (evt) => {
        if (evt.touches.length !== 1) return;
        const target = evt.target as HTMLElement | null;
        if (target?.closest("button")) return;

        startY = evt.touches[0].clientY;
        deltaY = 0;
        dragging = true;
        this.sheetEl.addClass("is-dragging");
      },
      { passive: true },
    );

    dragZone.addEventListener(
      "touchmove",
      (evt) => {
        if (!dragging || evt.touches.length !== 1) return;
        deltaY = Math.max(0, evt.touches[0].clientY - startY);
        if (deltaY > 0) {
          evt.preventDefault();
          this.sheetEl.setCssProps({
            transform: `translateY(${deltaY}px)`,
          });
        }
      },
      { passive: false },
    );

    const finishDrag = (): void => {
      if (!dragging) return;
      dragging = false;
      this.sheetEl.removeClass("is-dragging");

      if (deltaY > 90 && this.canDismiss()) {
        // Animate smoothly downward from the current drag position without jumping back up
        this.sheetEl.setCssProps({
          transform: "translateY(100%)",
        });
        this.close();
        return;
      }

      this.sheetEl.setCssProps({
        transform: "",
      });
    };

    dragZone.addEventListener("touchend", finishDrag, { passive: true });
    dragZone.addEventListener("touchcancel", finishDrag, { passive: true });
  }
}
