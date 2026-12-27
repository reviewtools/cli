import type { ColorMode } from "@reviewtools/shared";
import { colorModes, isColorMode } from "@reviewtools/shared";
import type { StorybookSource } from "./captureSnapshots.ts";

export interface StorybookCommand {
  source: StorybookSource;
  modes: readonly ColorMode[];
}

export const storybookOptions = {
  "react-native-url": { type: "string" },
  "storybook-dir": { type: "string" },
  "dark-globals": { type: "string" },
  modes: { type: "string", default: "light" },
} as const;

export const storybookUsage = `<storybook> is one of:
  --storybook-dir <directory> [--dark-globals <name:value>]
    The output of "storybook build". The globals turn the stories dark, when they
    do not follow the color mode of the system.
  --react-native-url <url>
    The page of a React Native Storybook that runs on the web.`;

export const modesUsage = `  --modes <light,dark>
    The color modes to capture: light by default. A story chooses its own with
    parameters.reviewtools.modes.`;

interface StorybookValues {
  "react-native-url"?: string;
  "storybook-dir"?: string;
  "dark-globals"?: string;
  modes: string;
}

/** Without a duplicate, and always in the same order. */
const parseModes = (value: string): readonly ColorMode[] => {
  const names = value.split(",").map((name) => name.trim());
  if (!names.every(isColorMode)) {
    throw new TypeError("--modes must be light, dark or light,dark");
  }
  return colorModes.filter((mode) => names.includes(mode));
};

const parseSource = ({
  "react-native-url": url,
  "storybook-dir": directory,
  "dark-globals": darkGlobals,
}: StorybookValues): StorybookSource => {
  if ((url === undefined) === (directory === undefined)) {
    throw new TypeError("Give either --storybook-dir or --react-native-url");
  }
  if (directory !== undefined) return { kind: "web", directory, darkGlobals };
  if (darkGlobals !== undefined) {
    throw new TypeError("--dark-globals goes with --storybook-dir");
  }
  if (!url || !/^https?:\/\//.test(url) || !URL.canParse(url)) {
    throw new TypeError("--react-native-url must be an http(s) url");
  }
  return { kind: "react-native", url };
};

export const parseStorybook = (values: StorybookValues): StorybookCommand => ({
  source: parseSource(values),
  modes: parseModes(values.modes),
});
