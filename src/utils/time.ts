import { getLocale, t } from "../i18n";

const MONTHS_GENITIVE_RU = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

const MONTHS_SHORT_RU = [
  "янв",
  "фев",
  "мар",
  "апр",
  "май",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

const MONTHS_FULL_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTHS_SHORT_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAYS_RU = [
  "Воскресенье",
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
];

const WEEKDAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatTimeHHMM(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatRelativeTime(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));

  if (diffSec < 60) {
    return t("timeJustNow");
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return t("timeMinAgo", { n: diffMin });
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return t("timeHourAgo", { n: diffHours });
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return t("timeYesterday");
  }
  if (diffDays < 7) {
    return t("timeDaysAgo", { n: diffDays });
  }

  const date = new Date(timestampMs);
  const months = getLocale() === "ru" ? MONTHS_SHORT_RU : MONTHS_SHORT_EN;
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return t("greetingMorning");
  if (hour >= 12 && hour < 18) return t("greetingAfternoon");
  if (hour >= 18 && hour < 23) return t("greetingEvening");
  return t("greetingNight");
}

export function formatHeaderDate(date: Date = new Date()): string {
  const isRu = getLocale() === "ru";
  const weekday = (isRu ? WEEKDAYS_RU : WEEKDAYS_EN)[date.getDay()];
  const day = date.getDate();
  const month = (isRu ? MONTHS_GENITIVE_RU : MONTHS_FULL_EN)[date.getMonth()];
  return isRu ? `${weekday}, ${day} ${month}` : `${weekday}, ${month} ${day}`;
}
