export type ColorMode = "dark" | "light";
export type ViewportName = "desktop" | "mobile";

export interface Viewport {
  width: number;
  height: number;
}

export interface Variant {
  mode: ColorMode;
  /** A size when the story asks for its own: see `readStoryViewport`. */
  viewport: Viewport | ViewportName;
}

export const colorModes: readonly ColorMode[] = ["light", "dark"];

export const isColorMode = (value: unknown): value is ColorMode =>
  value === "light" || value === "dark";

export const viewports: Record<ViewportName, Viewport> = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};

export const viewportNames: readonly ViewportName[] = ["mobile", "desktop"];

/** Of a side: past it, a size is a mistake more than a screen. */
const maxViewportSide = 4000;

const isViewportSide = (side: number): boolean =>
  Number.isInteger(side) && side > 0 && side <= maxViewportSide;

export const isViewport = ({ width, height }: Viewport): boolean =>
  isViewportSide(width) && isViewportSide(height);

export const getViewportSize = ({ viewport }: Variant): Viewport =>
  typeof viewport === "string" ? viewports[viewport] : viewport;

/**
 * `light-mobile`, or `light-375x667` for a story that has its own size: names a
 * variant in files and reports.
 */
export const getVariantKey = ({ mode, viewport }: Variant): string =>
  typeof viewport === "string"
    ? `${mode}-${viewport}`
    : `${mode}-${viewport.width}x${viewport.height}`;
