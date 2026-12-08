import { moment } from "obsidian";

export type Locale = "en" | "ru";

const EN = {
  // General & Commands
  viewTitle: "Dashboard",
  ribbonOpen: "Open dashboard",
  cmdOpen: "Open dashboard",
  cmdQuickCapture: "Quick capture",
  cmdCustomize: "Customize dashboard",

  // Greetings
  greetingMorning: "Good morning",
  greetingAfternoon: "Good afternoon",
  greetingEvening: "Good evening",
  greetingNight: "Good night",

  // Relative time
  timeJustNow: "just now",
  timeMinAgo: "{n} min ago",
  timeHourAgo: "{n} h ago",
  timeYesterday: "yesterday",
  timeDaysAgo: "{n} d ago",

  // Notices
  noticeSaved: "Saved",
  noticeSaveFailed: "Failed to save entry",
  noticeSettingsSaveFailed: "Failed to save dashboard settings",
  noticeQuickNoteFailed: "Failed to create note",
  noticeCommandNotFound: "Command not found: {id}",
  noticeNoteNotFound: "Note not found: {path}",
  noticeTileNoTarget: "Tile target is not set",
  noticeTaskUpdateFailed: "Failed to update task",
  noticeTaskAmbiguous: "Multiple identical tasks found; open the note to complete it",

  // Dock
  dockAria: "Quick actions",
  dockNewNote: "Note",
  dockCapture: "Capture",
  dockSearch: "Search",
  dockCustomize: "Customize",

  // Widgets metadata
  widgetQuickCaptureTitle: "Quick Capture",
  widgetQuickCaptureDesc: "Instant note or task capture into Inbox or Daily Note",
  widgetBentoTitle: "Quick Launch",
  widgetBentoDesc: "Grid of cards for notes, folders, and Obsidian commands",
  widgetContinueTitle: "Continue Writing",
  widgetContinueDesc: "Recently modified notes in a swipeable horizontal strip",
  widgetTasksTitle: "Tasks",
  widgetTasksDesc: "Uncompleted tasks with instant tap-to-complete",
  widgetHeatmapTitle: "Activity",
  widgetHeatmapDesc: "Mini heatmap of modified notes and current streak",

  // Quick Capture
  capturePlaceholder: "Quick thought or task…",
  captureSaveAria: "Save",
  captureModeNote: "Note",
  captureModeTask: "Task",
  captureModePlain: "Text",
  captureSheetSubtitle: "Append to {target}",
  captureSaveBtn: "Save",

  // Bento
  bentoEmpty: "No tiles yet. Add them in the dashboard editor.",
  bentoUntitled: "Untitled",

  // Continue Writing
  continueEmpty: "No recent notes yet",
  continueEmptyNote: "Empty note",

  // Tasks
  tasksAllDone: "All tasks completed",
  tasksSelectFolder: "Specify a folder in widget settings to load tasks",
  tasksCompleteAria: "Complete task: {text}",

  // Heatmap
  heatmapStreakUnitOne: "day streak",
  heatmapStreakUnitFew: "days streak",
  heatmapStreakUnitMany: "days streak",
  heatmapSub: "{count} notes in {days} d",
  heatmapAria: "Activity heatmap for recent days",

  // Bottom Sheet & Editor
  sheetCloseAria: "Close",
  editorTitle: "Customize dashboard",
  editorSubtitle: "Widget order, tiles, and options",
  editorSectionWidgets: "Widgets",
  editorSectionBehavior: "Behavior",
  editorMoveUpAria: "Move up",
  editorMoveDownAria: "Move down",
  editorToggleWidgetAria: "Toggle {title} widget",
  editorNoExtraSettings: "No additional settings.",

  // Behavior settings
  settingOpenOnStartup: "Open on startup",
  settingOpenOnStartupDesc: "Automatically open the dashboard when Obsidian starts.",
  settingReplaceNewTab: "Replace empty new tab",
  settingReplaceNewTabDesc: "Open the dashboard instead of the default empty new tab.",
  settingShowGreeting: "Show greeting",
  settingShowGreetingDesc: "Display the current date and greeting at the top of the dashboard.",
  settingShowBottomDock: "Show bottom dock",
  settingShowBottomDockDesc: "Show the 4-button bottom bar instead of the minimal floating Capture button.",
  settingThemePreset: "Visual style",
  settingThemePresetDesc: "Choose a visual preset that adapts automatically to your Obsidian theme.",
  themeAppleNative: "Apple Native",
  themeLinearMinimal: "Linear Minimal",
  themeLiquidGlass: "Liquid Glass",
  themeSwissGrid: "Swiss Grid",
  themeWarmEditorial: "Warm Editorial",
  themeZeroChrome: "Zero Chrome",
  settingGreetingName: "Greeting name",
  settingGreetingNameDesc: "Optional. For example: \"Good evening, Alex\".",
  settingGreetingNamePlaceholder: "Leave empty",
  settingHeadingGeneral: "General",
  settingHeadingWidgets: "Widgets",
  settingWidgetsAndOrder: "Widgets and layout",
  settingWidgetsAndOrderDesc: "Configure widgets, tiles, and order directly from the dashboard editor.",
  settingOpenEditorBtn: "Open dashboard editor",

  // Per-widget editor fields
  fieldTargetMode: "Save destination",
  optInboxFile: "File (Inbox)",
  optDailyNote: "Today's Daily Note",
  fieldFilePath: "File path",
  fieldDailyFolder: "Daily notes folder (fallback)",
  fieldDailyFormat: "Daily note date format (fallback)",
  fieldDefaultFormat: "Default format",
  optFormatTimestamp: "Timestamped (- HH:mm ...)",
  optFormatCheckbox: "Task (- [ ] ...)",
  optFormatPlain: "Plain text",

  fieldMobileGrid: "Mobile grid",
  optCols2: "2 columns (2×2)",
  optCols3: "3 columns (3×2)",
  btnAddTile: "Add tile",
  tileNewTitle: "New tile",
  tileFallbackName: "Tile #{n}",
  tileDeleteAria: "Delete tile",
  fieldTileTitle: "Title",
  fieldTileIcon: "Lucide icon",
  fieldTileAction: "Action",
  optActionNote: "Open note",
  optActionFolder: "Search folder",
  optActionCommand: "Obsidian command",
  fieldTileTarget: "Target / ID",
  fieldTileShowCount: "Show file count",

  fieldRecentLimit: "Number of cards (1–20)",
  fieldExcludedFolders: "Excluded folders (comma-separated)",

  fieldTasksSource: "Task source",
  optTasksDaily: "Today's Daily Note",
  optTasksFile: "Specific file",
  optTasksFolder: "Folder",
  fieldFolderPath: "Folder path",
  fieldMaxTasks: "Max tasks (1–50)",

  fieldHeatmapDays: "Period",
  optDays14: "14 days (2 weeks)",
  optDays28: "28 days (4 weeks)",
  optDays42: "42 days (6 weeks)",
} as const;

export type TranslationKey = keyof typeof EN;

const RU: Record<TranslationKey, string> = {
  // General & Commands
  viewTitle: "Dashboard",
  ribbonOpen: "Открыть дашборд",
  cmdOpen: "Open dashboard",
  cmdQuickCapture: "Quick capture",
  cmdCustomize: "Customize dashboard",

  // Greetings
  greetingMorning: "Доброе утро",
  greetingAfternoon: "Добрый день",
  greetingEvening: "Добрый вечер",
  greetingNight: "Доброй ночи",

  // Relative time
  timeJustNow: "только что",
  timeMinAgo: "{n} мин назад",
  timeHourAgo: "{n} ч назад",
  timeYesterday: "вчера",
  timeDaysAgo: "{n} дн назад",

  // Notices
  noticeSaved: "Сохранено",
  noticeSaveFailed: "Не удалось сохранить запись",
  noticeSettingsSaveFailed: "Не удалось сохранить настройки дашборда",
  noticeQuickNoteFailed: "Не удалось создать заметку",
  noticeCommandNotFound: "Команда не найдена: {id}",
  noticeNoteNotFound: "Заметка не найдена: {path}",
  noticeTileNoTarget: "У плитки не указана цель",
  noticeTaskUpdateFailed: "Не удалось обновить задачу",
  noticeTaskAmbiguous: "Найдено несколько одинаковых задач — откройте заметку вручную",

  // Dock
  dockAria: "Быстрые действия",
  dockNewNote: "Заметка",
  dockCapture: "Capture",
  dockSearch: "Поиск",
  dockCustomize: "Настроить",

  // Widgets metadata
  widgetQuickCaptureTitle: "Quick Capture",
  widgetQuickCaptureDesc: "Мгновенная запись мысли или задачи в Inbox или Daily Note",
  widgetBentoTitle: "Быстрый доступ",
  widgetBentoDesc: "Сетка карточек для заметок, папок и команд Obsidian",
  widgetContinueTitle: "Продолжить",
  widgetContinueDesc: "Последние изменённые заметки в горизонтальной ленте",
  widgetTasksTitle: "Задачи",
  widgetTasksDesc: "Незавершённые задачи с мгновенным выполнением по тапу",
  widgetHeatmapTitle: "Активность",
  widgetHeatmapDesc: "Мини-тепловая карта изменённых заметок и текущий стрик",

  // Quick Capture
  capturePlaceholder: "Быстрая мысль или задача…",
  captureSaveAria: "Сохранить",
  captureModeNote: "Заметка",
  captureModeTask: "Задача",
  captureModePlain: "Текст",
  captureSheetSubtitle: "Запись в {target}",
  captureSaveBtn: "Сохранить",

  // Bento
  bentoEmpty: "Нет плиток. Добавьте их в редакторе дашборда.",
  bentoUntitled: "Без названия",

  // Continue Writing
  continueEmpty: "Пока нет недавних заметок",
  continueEmptyNote: "Пустая заметка",

  // Tasks
  tasksAllDone: "Все задачи выполнены",
  tasksSelectFolder: "Укажите папку в настройках виджета",
  tasksCompleteAria: "Выполнить задачу: {text}",

  // Heatmap
  heatmapStreakUnitOne: "день подряд",
  heatmapStreakUnitFew: "дня подряд",
  heatmapStreakUnitMany: "дней подряд",
  heatmapSub: "{count} изм. за {days} дн.",
  heatmapAria: "Тепловая карта активности за последние дни",

  // Bottom Sheet & Editor
  sheetCloseAria: "Закрыть",
  editorTitle: "Настроить дашборд",
  editorSubtitle: "Порядок виджетов, плитки и параметры",
  editorSectionWidgets: "Виджеты",
  editorSectionBehavior: "Поведение",
  editorMoveUpAria: "Переместить вверх",
  editorMoveDownAria: "Переместить вниз",
  editorToggleWidgetAria: "Включить виджет {title}",
  editorNoExtraSettings: "Дополнительные настройки отсутствуют.",

  // Behavior settings
  settingOpenOnStartup: "Открывать при запуске",
  settingOpenOnStartupDesc: "Автоматически открывать дашборд при старте Obsidian.",
  settingReplaceNewTab: "Заменять пустую вкладку",
  settingReplaceNewTabDesc: "Открывать дашборд вместо стандартного пустого экрана новой вкладки.",
  settingShowGreeting: "Показывать приветствие",
  settingShowGreetingDesc: "Отображать дату и приветствие в верхней части дашборда.",
  settingShowBottomDock: "Показывать нижнюю панель (Dock)",
  settingShowBottomDockDesc: "Вместо минималистичной плавающей кнопки Capture показывать панель из 4 кнопок.",
  settingThemePreset: "Стиль оформления",
  settingThemePresetDesc: "Визуальный пресет поверх вашей текущей светлой или тёмной темы Obsidian.",
  themeAppleNative: "Apple Native (мягкий iOS)",
  themeLinearMinimal: "Linear Minimal (строгий)",
  themeLiquidGlass: "Liquid Glass (матовое стекло)",
  themeSwissGrid: "Swiss Grid (контрастная сетка)",
  themeWarmEditorial: "Warm Editorial (книжный)",
  themeZeroChrome: "Zero Chrome (ультра-минимализм)",
  settingGreetingName: "Имя в приветствии",
  settingGreetingNameDesc: "Опционально. Например: «Добрый вечер, David».",
  settingGreetingNamePlaceholder: "Оставьте пустым",
  settingHeadingGeneral: "Общие",
  settingHeadingWidgets: "Виджеты",
  settingWidgetsAndOrder: "Виджеты и порядок",
  settingWidgetsAndOrderDesc: "Настройка виджетов, плиток и порядка доступна прямо из редактора дашборда.",
  settingOpenEditorBtn: "Открыть редактор дашборда",

  // Per-widget editor fields
  fieldTargetMode: "Куда сохранять",
  optInboxFile: "Файл (Inbox)",
  optDailyNote: "Сегодняшняя Daily Note",
  fieldFilePath: "Путь к файлу",
  fieldDailyFolder: "Папка Daily Notes (если плагин выкл.)",
  fieldDailyFormat: "Формат имени Daily Note (если плагин выкл.)",
  fieldDefaultFormat: "Формат по умолчанию",
  optFormatTimestamp: "С временем (- HH:mm ...)",
  optFormatCheckbox: "Задача (- [ ] ...)",
  optFormatPlain: "Обычный текст",

  fieldMobileGrid: "Сетка на мобильном",
  optCols2: "2 колонки (2×2)",
  optCols3: "3 колонки (3×2)",
  btnAddTile: "Добавить плитку",
  tileNewTitle: "Новая плитка",
  tileFallbackName: "Плитка #{n}",
  tileDeleteAria: "Удалить плитку",
  fieldTileTitle: "Название",
  fieldTileIcon: "Иконка Lucide",
  fieldTileAction: "Действие",
  optActionNote: "Открыть заметку",
  optActionFolder: "Поиск по папке",
  optActionCommand: "Команда Obsidian",
  fieldTileTarget: "Цель / ID",
  fieldTileShowCount: "Показывать счётчик файлов",

  fieldRecentLimit: "Количество карточек (1–20)",
  fieldExcludedFolders: "Исключённые папки (через запятую)",

  fieldTasksSource: "Источник задач",
  optTasksDaily: "Сегодняшняя Daily Note",
  optTasksFile: "Конкретный файл",
  optTasksFolder: "Папка",
  fieldFolderPath: "Путь к папке",
  fieldMaxTasks: "Максимум задач (1–50)",

  fieldHeatmapDays: "Период",
  optDays14: "14 дней (2 недели)",
  optDays28: "28 дней (4 недели)",
  optDays42: "42 дня (6 недель)",
};

export function getLocale(): Locale {
  try {
    const loc = moment?.locale?.() ?? "en";
    if (typeof loc === "string" && loc.toLowerCase().startsWith("ru")) {
      return "ru";
    }
  } catch {
    // Fallback to English
  }
  return "en";
}

export function t(
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const dict = getLocale() === "ru" ? RU : EN;
  let value: string = dict[key] ?? EN[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      value = value.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return value;
}

export function formatStreakUnit(count: number): string {
  if (getLocale() !== "ru") {
    return count === 1 ? t("heatmapStreakUnitOne") : t("heatmapStreakUnitMany");
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return t("heatmapStreakUnitOne");
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return t("heatmapStreakUnitFew");
  }
  return t("heatmapStreakUnitMany");
}
