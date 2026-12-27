/**
 * Draws the banners that head the comment of a pull request, one per state, in
 * `assets/comment`: `node scripts/build-comment-banners.ts`.
 *
 * A picture made of pixels, that a handle compares with the one before; or the
 * bars of a number, against its limit. What waits for someone loops, what is
 * settled plays once. An svg shown as an image runs no script, so css alone moves
 * it, and there is a file per theme: GitHub picks one with a `<picture>`.
 */
import { mkdirSync, writeFileSync } from "node:fs";

const outputDirectory = new URL("../assets/comment/", import.meta.url);

const cell = 7;
const pixel = 5;
const columns = 102;
const rows = 11;
const width = columns * cell;
const height = rows * cell;

type Tone = "danger" | "info" | "muted" | "success" | "warning";
type Theme = "dark" | "light";

const colors: Record<Theme, Record<Tone, string>> = {
  light: {
    muted: "#8c959f",
    info: "#0062cc",
    success: "#1a7f37",
    warning: "#bf8700",
    danger: "#cf222e",
  },
  dark: {
    muted: "#7d8590",
    info: "#4da3ff",
    success: "#3fb950",
    warning: "#e3b341",
    danger: "#ff7b72",
  },
};

/** Seeded: a run without any change writes the same files. */
const createRandom = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

interface PixelParams {
  column: number;
  row: number;
  opacity: number;
}

/** One path for each opacity: a thousand `<rect>` would weigh ten times more. */
const renderPixels = (pixels: readonly PixelParams[]): string =>
  [...Map.groupBy(pixels, ({ opacity }) => opacity)]
    .map(([opacity, group]) => {
      const path = group
        .map(
          ({ column, row }) =>
            `M${column * cell + 1} ${row * cell + 1}h${pixel}v${pixel}h-${pixel}z`,
        )
        .join("");
      return `<path opacity="${opacity}" d="${path}"/>`;
    })
    .join("");

/** What changed in the picture: a badge, a card, a button. */
const changedAreas = [
  { column: 15, row: 2, width: 9, height: 3 },
  { column: 36, row: 3, width: 20, height: 6 },
  { column: 68, row: 1, width: 7, height: 4 },
  { column: 80, row: 6, width: 13, height: 3 },
];

const isChanged = (column: number, row: number): boolean =>
  changedAreas.some((area) => {
    const x = column - area.column;
    const y = row - area.row;
    const isInside = x >= 0 && x < area.width && y >= 0 && y < area.height;
    // Without its corners, it is round.
    const isCorner =
      (x === 0 || x === area.width - 1) && (y === 0 || y === area.height - 1);
    return isInside && !isCorner;
  });

const listCells = (): { column: number; row: number }[] =>
  Array.from({ length: rows * columns }, (_, index) => ({
    column: index % columns,
    row: Math.floor(index / columns),
  }));

const shades = [0.07, 0.13, 0.24];

const renderPicture = (tone: Tone, theme: Theme): string => {
  const random = createRandom(7);
  const palette = colors[theme];
  const cells = listCells().map((item) => ({
    ...item,
    opacity: shades[Math.floor(random() * shades.length)] ?? 0.2,
  }));
  const ground = cells.filter(({ column, row }) => !isChanged(column, row));
  const changed = cells.filter(({ column, row }) => isChanged(column, row));
  return [
    `<g fill="${palette.muted}">${renderPixels(cells)}</g>`,
    '<g class="after">',
    `<g fill="${palette.muted}">${renderPixels(ground)}</g>`,
    `<g fill="${palette[tone]}">${renderPixels(
      changed.map((item) => ({ ...item, opacity: 0.55 + item.opacity })),
    )}</g>`,
    "</g>",
  ].join("");
};

const renderHandle = (tone: Tone, theme: Theme): string => {
  const middle = height / 2;
  return [
    `<g class="handle" fill="${colors[theme][tone]}">`,
    `<rect x="-1" width="2" height="${height}"/>`,
    `<circle cy="${middle}" r="8" stroke="${theme === "light" ? "#fff" : "#0d1117"}" stroke-width="3"/>`,
    "</g>",
  ].join("");
};

/** The handle and what it uncovers go together, from a share to another. */
const createSweep = (from: number, to: number, animation: string): string => {
  const at = (share: number) => ({
    clip: `clip-path:inset(0 ${Math.round((1 - share) * 100)}% 0 0)`,
    move: `transform:translateX(${Math.round(share * width)}px)`,
  });
  const [start, end] = [at(from), at(to)];
  return [
    `.after{animation:after ${animation}}.handle{animation:handle ${animation}}`,
    `@keyframes after{0%,8%{${start.clip}}92%,to{${end.clip}}}`,
    `@keyframes handle{0%,8%{${start.move}}92%,to{${end.move}}}`,
    // Still, it shows both sides.
    `@media(prefers-reduced-motion:reduce){.after,.handle{animation:none}.after{${at(0.6).clip}}.handle{${at(0.6).move}}}`,
  ].join("");
};

/** The height of the bars of a number that grows, in pixels. */
const barHeights = Array.from({ length: 34 }, (_, index) => {
  const random = createRandom(index * 97 + 11)();
  return Math.min(3 + Math.floor(index / 9) + Math.floor(random * 2.4), 7);
});
const lastBars = [8, 10, 11];

const renderBars = (tone: Tone, theme: Theme, hasLimit: boolean): string => {
  const palette = colors[theme];
  const toPixels = (heights: readonly number[], first: number) =>
    heights.flatMap((size, bar) =>
      Array.from({ length: size }, (_, index) => [
        { column: (first + bar) * 3 - 5, row: rows - 1 - index, opacity: 0.3 },
        { column: (first + bar) * 3 - 4, row: rows - 1 - index, opacity: 0.3 },
      ]).flat(),
    );
  const before = toPixels(barHeights.slice(3), 3);
  const last = toPixels(lastBars, 32).map((item) => ({
    ...item,
    opacity: 0.9,
  }));
  const limitRow = 3;
  return [
    `<g fill="${palette.muted}">${renderPixels(before.filter(({ column }) => column < 91))}</g>`,
    `<g class="last" fill="${palette[tone]}">${renderPixels(last)}</g>`,
    hasLimit
      ? `<path class="limit" d="M0 ${limitRow * cell}H${width}" stroke="${palette[tone]}" stroke-width="2" stroke-dasharray="7 7" fill="none"/>`
      : "",
  ].join("");
};

interface Scene {
  style: string;
  render: (theme: Theme) => string;
}

const createPictureScene = (tone: Tone, handleTone: Tone, sweep: string) => ({
  style: sweep,
  render: (theme: Theme) =>
    renderPicture(tone, theme) + renderHandle(handleTone, theme),
});

const barsStyle = (motion: string): string =>
  `.last{animation:last ${motion}}@keyframes last{50%{opacity:.4}}.limit{animation:limit 2s linear infinite}@keyframes limit{to{stroke-dashoffset:-14}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;

const back = "7s cubic-bezier(.45,0,.55,1) infinite alternate";

const scenes: Record<string, Scene> = {
  comparing: createPictureScene(
    "muted",
    "muted",
    createSweep(0.02, 0.98, "4s linear infinite"),
  ),
  "to-review": createPictureScene(
    "info",
    "info",
    createSweep(0.12, 0.93, back),
  ),
  "to-rework": createPictureScene(
    "danger",
    "danger",
    createSweep(0.93, 0.3, back),
  ),
  settled: createPictureScene(
    "success",
    "success",
    createSweep(0.02, 0.97, "3s cubic-bezier(.3,0,.2,1) both"),
  ),
  failing: {
    style: barsStyle("2.4s ease-in-out infinite"),
    render: (theme) => renderBars("danger", theme, true),
  },
  worse: {
    style: barsStyle("3.2s ease-in-out infinite"),
    render: (theme) => renderBars("warning", theme, false),
  },
};

/** Fades into the page on both sides. */
const edges = [
  '<linearGradient id="edges"><stop stop-color="#fff" stop-opacity="0"/>',
  '<stop offset=".08" stop-color="#fff"/><stop offset=".92" stop-color="#fff"/>',
  '<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
  `<mask id="fade"><rect width="${width}" height="${height}" fill="url(#edges)"/></mask>`,
].join("");

/** A page shows them to who asks for less motion: a browser tells no image so. */
const stillStyle =
  "*{animation-play-state:paused!important;animation-delay:-3.2s!important}";

mkdirSync(outputDirectory, { recursive: true });
for (const [name, { style, render }] of Object.entries(scenes)) {
  for (const theme of ["light", "dark"] as const) {
    for (const suffix of ["", "-still"]) {
      writeFileSync(
        new URL(`${name}-${theme}${suffix}.svg`, outputDirectory),
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><style>${style}${suffix === "" ? "" : stillStyle}</style>${edges}<g mask="url(#fade)">${render(theme)}</g></svg>\n`,
      );
    }
  }
}
