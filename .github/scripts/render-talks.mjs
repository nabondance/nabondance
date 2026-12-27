// Rebuilds the talk cards (talk-cards/*.svg) and the talks section of README.md
// (between the TALKS markers) from talks.json.
// Also used by nabondance.me, which reads talks.json directly.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const EMOJI_BASE =
  "https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Keep in sync with the flags on nabondance.me (src/app/talks/page.tsx).
const LANGUAGES = ["en", "fr"];
const CARDS_DIR = "talk-cards";
// Card gradient per event. White text must stay readable on both colors.
const COLORS = {
  ftd: ["#172554", "#2f4fc4"],
  "awt-paris": ["#0c4a6e", "#0272b8"],
  vivatech: ["#701a75", "#be185d"],
  dreamforce: ["#3b0764", "#7c3aed"],
  "paris-dev-group": ["#7c2d12", "#b45309"],
  "irish-dreamin": ["#064e3b", "#047857"],
};
const DEFAULT_COLORS = ["#1f2937", "#4b5563"];
const START = "<!--TALKS:start-->";
const END = "<!--TALKS:end-->";

const { events, talks } = JSON.parse(readFileSync("talks.json", "utf8"));

const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const emojiUrl = (path) => `${EMOJI_BASE}${encodeURI(path)}.png`;

const link = (href, text) => `<a href="${escape(href)}">${escape(text)}</a>`;

const slug = (text) =>
  text.normalize("NFD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_-]+/g, "-");

// SVG text does not wrap: split long titles into two lines of similar length.
const wrap = (text) => {
  if (text.length <= 32) return [text];
  const words = text.replaceAll(/ (?=[?!:;])/g, "\u00a0").split(" ");
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longest = (lines) => Math.max(...lines.map((line) => line.length));
  const best = splits.sort((a, b) => longest(a) - longest(b))[0] ?? [text];
  return best.map((line) => (line.length > 34 ? `${line.slice(0, 33).trimEnd()}…` : line));
};

const parseTalk = (talk, index) => {
  const where = `talks[${index}] "${talk.title}"`;
  const event = events[talk.event];
  if (!event) throw new Error(`${where}: unknown event "${talk.event}"`);
  const match = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(talk.date ?? "");
  if (!match) throw new Error(`${where}: date must be YYYY or YYYY-MM, got "${talk.date}"`);
  if (!talk.slides && !talk.repo) throw new Error(`${where}: needs slides or repo`);
  if (!LANGUAGES.includes(talk.lang)) {
    throw new Error(`${where}: lang must be one of ${LANGUAGES.join(", ")}, got "${talk.lang}"`);
  }

  const [, year, month] = match;
  return {
    ...talk,
    eventName: event.name,
    emoji: event.emoji,
    colors: COLORS[talk.event] ?? DEFAULT_COLORS,
    when: [month && MONTHS[Number(month) - 1], year].filter(Boolean).join(" "),
    file: `${CARDS_DIR}/${talk.date}-${talk.event}-${slug(talk.title)}.svg`,
  };
};

const renderCard = (talk, image) => {
  const lines = wrap(talk.title);
  const top = lines.length === 1 ? 63 : 53;
  const title = lines.map((line, i) => `<tspan x="88" y="${top + i * 21}">${escape(line)}</tspan>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="394" height="118" viewBox="0 0 394 118">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${talk.colors[0]}"/><stop offset="1" stop-color="${talk.colors[1]}"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <clipPath id="card"><rect x="3" y="3" width="388" height="112" rx="16"/></clipPath>
  </defs>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; fill: #fff }
    .title { font-size: 16.5px; font-weight: 700 }
    .small { font-size: 12px }
    .emoji { animation: float 4s ease-in-out infinite }
    @keyframes float { 50% { transform: translateY(-5px) } }
    @media (prefers-reduced-motion: reduce) { .emoji { animation: none } }
  </style>
  <g clip-path="url(#card)">
    <rect width="394" height="118" fill="url(#bg)"/>
    <circle cx="46" cy="59" r="70" fill="url(#glow)"/>
    <circle cx="372" cy="8" r="62" fill="#fff" opacity=".06"/>
    <circle cx="340" cy="122" r="44" fill="#fff" opacity=".05"/>
  </g>
  <image class="emoji" x="18" y="32" width="56" height="56" href="${image}"/>
  <text class="small" x="88" y="29" font-weight="600">${escape(talk.eventName)}</text>
  <text class="small" x="376" y="29" text-anchor="end">${talk.when}</text>
  <text class="title">${title}</text>
  <text class="small" x="88" y="100">${talk.lang.toUpperCase()}</text>
  <text class="small" x="376" y="100" text-anchor="end" font-weight="600">${talk.slides ? "Slides" : "Code"} →</text>
</svg>
`;
};

// raw.githubusercontent.com sometimes answers 429 or 5xx: retry those before failing.
const loadEmoji = async (path, attempt = 1) => {
  const response = await fetch(emojiUrl(path));
  if (response.ok) {
    return `data:image/png;base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
  }
  if (attempt === 5 || (response.status !== 429 && response.status < 500)) {
    throw new Error(`emoji "${path}": HTTP ${response.status}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
  return loadEmoji(path, attempt + 1);
};

// talks.json is oldest first; the README shows the latest talk first.
const parsed = talks.map(parseTalk).reverse();
// Images inside an <img> SVG cannot be remote, so the emojis are embedded.
const paths = [...new Set(parsed.map((talk) => talk.emoji))];
const images = Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await loadEmoji(path)])));

rmSync(CARDS_DIR, { recursive: true, force: true });
mkdirSync(CARDS_DIR);
for (const talk of parsed) writeFileSync(talk.file, renderCard(talk, images[talk.emoji]));

// Fixed-width images: two cards per row on desktop, one on mobile.
const cards = parsed.map((talk) => {
  const alt = escape(`${talk.title} (${talk.eventName}, ${talk.when})`);
  return `<a href="${escape(talk.slides ?? talk.repo)}"><img src="${talk.file}" alt="${alt}" width="394" /></a>`;
});
const replays = parsed.filter((talk) => talk.video).map((talk) => link(talk.video, talk.title));

const block = [
  START,
  "<p>",
  ...cards,
  "</p>",
  ...(replays.length
    ? [`<p><img src="${emojiUrl("Objects/Film Projector")}" alt="Film Projector" width="25" height="25" /> Replays: ${replays.join(" · ")}</p>`]
    : []),
  END,
].join("\n");

const readme = readFileSync("README.md", "utf8");
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start === -1 || end === -1) throw new Error(`README.md must contain ${START} and ${END}`);

writeFileSync("README.md", readme.slice(0, start) + block + readme.slice(end + END.length));
