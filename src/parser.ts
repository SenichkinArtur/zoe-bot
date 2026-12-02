import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import "dayjs/locale/uk.js";
import { ScheduleType, type Schedule } from "./types.js";

dayjs.extend(customParseFormat);

const decodeHtmlEntities = (text: string): string => {
  return text
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_match, dec) => String.fromCharCode(dec));
};

const MONTH_NUMERIC: Readonly<Record<string, number>> = {
  січня: 1,
  лютого: 2,
  березня: 3,
  квітня: 4,
  травня: 5,
  червня: 6,
  липня: 7,
  серпня: 8,
  вересня: 9,
  жовтня: 10,
  листопада: 11,
  грудня: 12,
};

const parseScheduleDate = (
  day: string | undefined,
  month: string | undefined,
  year = dayjs().year(),
): Dayjs | null => {
  if (!day || !month) return null;

  const monthName = month.toLowerCase();
  const monthValue = MONTH_NUMERIC[monthName];
  const date =
    typeof monthValue === "number"
      ? dayjs(`${day} ${monthValue} ${year}`, "D M YYYY", "uk")
      : dayjs(`${day} ${monthName} ${year}`, "D MMMM YYYY", "uk");

  return date.isValid() ? date : null;
};

const QUEUES: (keyof Schedule)[] = [
  "1.1",
  "1.2",
  "2.1",
  "2.2",
  "3.1",
  "3.2",
  "4.1",
  "4.2",
  "5.1",
  "5.2",
  "6.1",
  "6.2",
];

const extractSchedule = (articleArray: string[]): Schedule => {
  const schedule: Schedule = {
    "1.1": "",
    "1.2": "",
    "2.1": "",
    "2.2": "",
    "3.1": "",
    "3.2": "",
    "4.1": "",
    "4.2": "",
    "5.1": "",
    "5.2": "",
    "6.1": "",
    "6.2": "",
  };

  QUEUES.forEach((queueNumber) => {
    const scheduleItem: string | undefined = articleArray.find((a: string) =>
      a.includes(queueNumber),
    );
    if (!scheduleItem) return;

    const rawSchedule = scheduleItem
      .replace("<p>", "")
      .replace("</p>", "")
      .replace("<br>", "")
      .replace("<br />", "")
      .replace("Черга ", "")
      .replaceAll("з ", "")
      .replaceAll("до", "–")
      .slice(5);

    schedule[queueNumber] = decodeHtmlEntities(rawSchedule);
  });

  return schedule;
};

const parseTitleNew = (title: string): Dayjs | null => {
  const titleArray = title.split(" ");
  const day = titleArray[0];
  const month = titleArray[1];

  if (day && month) {
    return parseScheduleDate(day.match(/\d+$/)?.at(0), month);
  }

  return null;
};
const parseTitleUpdated = (title: string): Dayjs | null => {
  const titleArray = title.split(" ");
  const day = titleArray[3];
  const month = titleArray[4];

  return parseScheduleDate(day, month);
};

export const parse = (
  data: string,
):
  | { date: Dayjs | null; schedule: Schedule; scheduleType: ScheduleType }
  | undefined => {
  const mainSection = data.split('<main role="main">')[1]; // section with all schedules
  if (!mainSection) return undefined;

  const articles = mainSection.split('<article id="').slice(1); // array of post with schedules
  const lastArticle = articles[0];
  if (!lastArticle) return undefined;

  const lastArticleArray = lastArticle.split("\n"); // last posted schedule
  const lastArticleTitle = lastArticleArray.find(
    (a: string) =>
      a.includes("ПО ЗАПОРІЗЬКІЙ ОБЛАСТІ") || a.includes("СКОРЕГОВАНИЙ"),
  );
  if (!lastArticleTitle) return undefined;

  const lastArticleTitleTrimmed = lastArticleTitle
    .trim()
    .replace("<h2>", "")
    .replace("</h2>", "");
  const schedule = extractSchedule(lastArticleArray);

  const parsers: Record<
    string,
    () => { date: Dayjs | null; schedule: Schedule; scheduleType: ScheduleType }
  > = {
    // new schedule
    "ДІЯТИМУТЬ ГПВ": () => ({
      date: parseTitleNew(lastArticleTitleTrimmed),
      schedule,
      scheduleType: ScheduleType.New,
    }),
    // updated schedule
    "ОНОВЛЕНО ГПВ": () => ({
      date: parseTitleUpdated(lastArticleTitleTrimmed),
      schedule,
      scheduleType: ScheduleType.Updated,
    }),
  };
  const matchedKey = Object.keys(parsers).find((key) =>
    lastArticleTitleTrimmed.includes(key),
  );
  const parser = matchedKey ? parsers[matchedKey] : undefined;

  return parser ? parser() : undefined;
};
