// Rebuilds the talks list in README.md (between the TALKS markers) from talks.json.
// Also used by nabondance.me, which reads talks.json directly.
import { readFileSync, writeFileSync } from "node:fs";

const EMOJI_BASE =
  "https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Keep in sync with the flags on nabondance.me (src/app/talks/page.tsx).
const FLAGS = { en: "🇬🇧", fr: "🇫🇷" };
const START = "<!--TALKS:start-->";
const END = "<!--TALKS:end-->";

const { events, talks } = JSON.parse(readFileSync("talks.json", "utf8"));

const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const emoji = (path, size, attributes = "") =>
  `<img src="${EMOJI_BASE}${encodeURI(path)}.png" alt="${path.split("/").pop()}" width="${size}" height="${size}"${attributes} />`;

const link = (href, text) => `<a href="${escape(href)}">${escape(text)}</a>`;

const renderTalk = (talk, index) => {
  const where = `talks[${index}] "${talk.title}"`;
  const event = events[talk.event];
  if (!event) throw new Error(`${where}: unknown event "${talk.event}"`);
  const match = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(talk.date ?? "");
  if (!match) throw new Error(`${where}: date must be YYYY or YYYY-MM, got "${talk.date}"`);
  if (!talk.slides && !talk.repo) throw new Error(`${where}: needs slides or repo`);
  if (!FLAGS[talk.lang]) {
    throw new Error(`${where}: lang must be one of ${Object.keys(FLAGS).join(", ")}, got "${talk.lang}"`);
  }

  const [, year, month] = match;
  const when = [month && MONTHS[Number(month) - 1], year].filter(Boolean).join(" ");
  const icon = (path) => emoji(path, 18, ' align="absmiddle"');
  const links = [
    talk.slides && `${icon("Objects/Bar Chart")}&nbsp;${link(talk.slides, "slides")}`,
    talk.repo && `${icon("Objects/Laptop")}&nbsp;${link(talk.repo, "code")}`,
    talk.video && `${icon("Objects/Film Projector")}&nbsp;${link(talk.video, "video")}`,
  ].filter(Boolean);
  return [
    "  <tr>",
    `    <td width="40">${emoji(event.emoji, 40)}</td>`,
    `    <td><b>${link(talk.slides ?? talk.repo, talk.title)}</b><br><sub>${escape(event.name)} · ${when} · ${FLAGS[talk.lang]}</sub></td>`,
    `    <td width="68" nowrap>${links.join("<br>")}</td>`,
    "  </tr>",
  ].join("\n");
};

// talks.json is oldest first; the README shows the latest talk first.
const block = [START, "<table>", ...talks.map(renderTalk).reverse(), "</table>", END].join("\n");

const readme = readFileSync("README.md", "utf8");
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start === -1 || end === -1) throw new Error(`README.md must contain ${START} and ${END}`);

writeFileSync("README.md", readme.slice(0, start) + block + readme.slice(end + END.length));
