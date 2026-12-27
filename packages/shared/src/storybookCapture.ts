import type { ColorMode, Viewport } from "./visual/variants.ts";
import { colorModes, isViewport } from "./visual/variants.ts";

/**
 * How the CLI drives a React Native Storybook shown on the web. The Storybook
 * route installs the bridge when its url carries the capture parameter, and
 * then renders the story alone, without the Storybook interface.
 */
export const storybookCaptureParam = "reviewtoolsCapture";

export const storybookCaptureBridgeKey = "__REVIEWTOOLS_STORYBOOK__";

/**
 * `check` renders and plays a story without comparing an image: only its
 * failure is reported.
 */
export type StoryTreatment = "capture" | "check" | "skip";

export interface CapturableStory {
  id: string;
  title: string;
  name: string;
  treatment: StoryTreatment;
  /** The only size it is made for: see `readStoryViewport`. */
  viewport: Viewport | undefined;
  /** Those it asks for, instead of the ones of its project. */
  modes: readonly ColorMode[] | undefined;
}

/** As Storybook holds it: the CLI reads its parameters, the page does not. */
export interface BridgedStory {
  id: string;
  title: string;
  name: string;
  parameters: Record<string, unknown> | undefined;
  /** Those of the story, not the ones of the toolbar. */
  globals: Record<string, unknown> | undefined;
}

/**
 * Written by hand in the Storybook route of a project, as the README shows: kept
 * to what only the page can do.
 */
export interface StorybookCaptureBridge {
  /** False until every story is prepared and the first one is on screen. */
  isReady: () => boolean;
  listStories: () => BridgedStory[];
  /** The story is on screen once an element holds its id as `data-testid`. */
  showStory: (storyId: string) => void;
}

/** `parameters.reviewtools` of a story. */
export interface StoryReviewtoolsParameters {
  /** Leaves it out altogether. */
  exclude?: boolean;
  /** False for a test: played, and reported when it fails, never compared. */
  snapshot?: boolean;
  /** The color modes to capture it in: `["light", "dark"]`. */
  modes?: ColorMode[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * From `parameters.reviewtools`, else from the parameter Chromatic reads: stories
 * written for it need no change.
 */
export const readStoryTreatment = (
  parameters: Record<string, unknown> | undefined,
): StoryTreatment => {
  const { reviewtools, chromatic } = parameters ?? {};
  if (isRecord(reviewtools)) {
    if (reviewtools.exclude === true) return "skip";
    if (typeof reviewtools.snapshot === "boolean") {
      return reviewtools.snapshot ? "capture" : "check";
    }
  }
  return isRecord(chromatic) && chromatic.disableSnapshot === true
    ? "check"
    : "capture";
};

/** `reviewtools: { modes: ["light", "dark"] }`; undefined for a list of none. */
export const readStoryModes = (
  parameters: Record<string, unknown> | undefined,
): readonly ColorMode[] | undefined => {
  const reviewtools = parameters?.reviewtools;
  if (!isRecord(reviewtools) || !Array.isArray(reviewtools.modes)) {
    return undefined;
  }
  const modes = colorModes.filter((mode) =>
    (reviewtools.modes as unknown[]).includes(mode),
  );
  return modes.length === 0 ? undefined : modes;
};

/** Those Storybook knows without being told: its `MINIMAL_VIEWPORTS`. */
const storybookViewports: Record<string, unknown> = {
  mobile1: { styles: { width: "320px", height: "568px" } },
  mobile2: { styles: { width: "414px", height: "896px" } },
  tablet: { styles: { width: "834px", height: "1112px" } },
  desktop: { styles: { width: "1280px", height: "1024px" } },
};

const readPixels = (value: unknown): number =>
  typeof value === "string" && /^\d+px$/.test(value)
    ? Number.parseInt(value, 10)
    : Number.NaN;

interface StoryViewportParams {
  parameters: Record<string, unknown> | undefined;
  /** Those of the story, not the ones of the toolbar. */
  globals: Record<string, unknown> | undefined;
}

/**
 * The size a story chooses in Storybook: the `viewport` global, or the
 * `defaultViewport` parameter it replaced. Undefined without one, and for one
 * that is no fixed size, as `100%`.
 */
export const readStoryViewport = ({
  parameters,
  globals,
}: StoryViewportParams): Viewport | undefined => {
  const parameter = isRecord(parameters?.viewport) ? parameters.viewport : {};
  const selected = globals?.viewport;
  const { value: name = parameter.defaultViewport, isRotated } = isRecord(
    selected,
  )
    ? selected
    : { value: selected, isRotated: false };
  if (typeof name !== "string") return undefined;

  const options = parameter.options ?? parameter.viewports;
  const option =
    (isRecord(options) ? options[name] : undefined) ?? storybookViewports[name];
  if (!isRecord(option) || !isRecord(option.styles)) return undefined;
  const width = readPixels(option.styles.width);
  const height = readPixels(option.styles.height);
  const viewport =
    isRotated === true ? { width: height, height: width } : { width, height };
  return isViewport(viewport) ? viewport : undefined;
};

interface DescribeStoryParams extends Pick<
  BridgedStory,
  "id" | "name" | "title"
> {
  /** Json of its `parameters` and `globals`: the rest cannot leave the page. */
  settings: string | undefined;
}

export const describeCapturableStory = ({
  id,
  title,
  name,
  settings = "{}",
}: DescribeStoryParams): CapturableStory => {
  const { parameters, globals } = JSON.parse(settings) as Partial<
    Record<string, Record<string, unknown>>
  >;
  return {
    id,
    title,
    name,
    treatment: readStoryTreatment(parameters),
    modes: readStoryModes(parameters),
    viewport: readStoryViewport({ parameters, globals }),
  };
};
