import { DOMParser } from "@b-fuze/deno-dom";
import { sortBy } from "@std/collections";

const DAYS = [
  {
    date: Temporal.PlainDate.from("2026-07-29"),
    url: "https://tmsqr.app/api/timetable/690cb51863cc9/stage/65535",
  },
  {
    date: Temporal.PlainDate.from("2026-07-30"),
    url: "https://tmsqr.app/api/timetable/690cb51863cc9/stage/65536",
  },
  {
    date: Temporal.PlainDate.from("2026-07-31"),
    url: "https://tmsqr.app/api/timetable/690cb51863cc9/stage/65537",
  },
  {
    date: Temporal.PlainDate.from("2026-08-01"),
    url: "https://tmsqr.app/api/timetable/690cb51863cc9/stage/65538",
  },
];
const NIL_DATETIME = "1970-01-01 00:00:00";

interface Timetable {
  startTime: string;
  endTime: string;
  stages: Stage[];
}

interface Stage {
  title: string;
  subTitle?: string;
  id: number;
  performances: Performance[];
}

interface Performance {
  artist: string;
  id: number;
  start: string;
  end: string;
  info: string;
  artistJson: ArtistJson;
}

interface ArtistJson {
  ID: number;
  Title: string;
  Description?: string;
  ImageURL: string;
  SocialLinks: SocialLink[];
  YoutubePreview?: string;
}

interface SocialLink {
  ClassName: string;
  LastEdited: string;
  Created: string;
  Type: string;
  Url: string;
  ArtistID: number;
  FestivalID: number;
  EditionID: number;
  ID: number;
  RecordClassName: string;
}

interface Act {
  stage: string;
  start: string;
  end: string;
  act: string;
  blurb?: string;
  url?: string;
}

const actsPromises = DAYS.map(async (day) => {
  const response = await fetch(day.url);
  const timetable: Timetable = await response.json();
  return timetable.stages.flatMap((stage) => {
    return stage.performances.flatMap((performance): Act[] => {
      if (performance.start === NIL_DATETIME) return skip();
      if (performance.end === NIL_DATETIME) return skip();

      const start = Temporal.PlainDateTime.from(performance.start);
      const end = Temporal.PlainDateTime.from(performance.end);
      const duration = start.until(end).total({ unit: "minutes" });
      const _4_HOURS = Temporal.Duration.from({ hours: 4 }).total({
        unit: "minutes",
      });
      if (duration > _4_HOURS) clampTo4Hours();

      return [{
        stage: stage.title,
        start: performance.start,
        end: performance.end,
        act: performance.artist,
        blurb: performance.artistJson.Description &&
          htmlToPlainText(performance.artistJson.Description),
        url: performance.artistJson.YoutubePreview ??
          sortSocialLinksByRelevance(performance.artistJson.SocialLinks)[0]
            ?.Url,
      }];

      function skip() {
        console.error(
          `skipping performance ${performance.artist} because start or end time is ${NIL_DATETIME}`,
        );

        return [];
      }

      function clampTo4Hours() {
        console.error(
          `clamping performance ${performance.artist} from ${duration} minutes to 4 hours`,
        );

        const clampedEnd = start.add({ hours: 4 });
        const date = start.toPlainDate();
        const time = clampedEnd.toPlainTime();
        performance.end = `${date.toJSON()} ${time.toJSON()}`;
      }
    });
  });
});

const acts = await Promise.all(actsPromises);

for (const act of acts.flat()) {
  console.log(`act = ${JSON.stringify(act)}`);
}

function sortSocialLinksByRelevance(
  socialLinks: SocialLink[],
): SocialLink[] {
  const typeToPriority: Partial<Record<string, number>> = {
    "spotify": 1,
    "instagram": 2,
    "youtube": 3,
  };
  return sortBy(socialLinks, (link) => {
    return typeToPriority[link.Type] ?? Infinity;
  });
}

function htmlToPlainText(html: string): string {
  const parser = new DOMParser();
  const document = parser.parseFromString(html, "text/html");

  document.querySelectorAll("br").forEach((br) => {
    const textNode = document.createTextNode("\n");
    br.replaceWith(textNode);
  });

  document.querySelectorAll("p").forEach((p) => {
    p.append("\n");
  });

  return document.body.textContent.trim().replaceAll(/(\s*\n\s*){2,}/g, "\n");
}
