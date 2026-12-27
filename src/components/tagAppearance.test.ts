import { theme } from "antd";
import { describe, expect, it } from "vitest";
import type { TypeKind } from "../schema/describe";
import { tagAppearance } from "./tagAppearance";

// Listed through a record, so that a new kind of type cannot be left out.
const kinds = Object.keys({
    null: 0,
    primitive: 0,
    logical: 0,
    record: 0,
    enum: 0,
    fixed: 0,
    array: 0,
    map: 0,
    union: 0,
    reference: 0,
    unknown: 0,
} satisfies Record<TypeKind, 0>) as TypeKind[];

/** Relative luminance and contrast as WCAG defines them, of colours written #rrggbb. */
const luminance = (hex: string): number => {
    const [red, green, blue] = [1, 3, 5]
        .map(start => parseInt(hex.slice(start, start + 2), 16) / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrast = (one: string, other: string): number => {
    const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
};

describe("tag colours", () => {
    const lightTokens = theme.getDesignToken() as unknown as { [name: string]: string };
    const darkTokens = theme.getDesignToken({ algorithm: theme.darkAlgorithm }) as unknown as { [name: string]: string };

    // As antd draws them: white on a solid tag; on an outlined one the hue's seventh shade on its first, unless overridden.
    it.each(kinds)("can be read in light mode for %s", kind => {
        const { color, variant, style } = tagAppearance(kind, false);
        const [text, fill] = variant === "solid"
            ? ["#ffffff", color!]
            : [
                (style as { color?: string } | undefined)?.color ?? lightTokens[`${color}7`],
                (style as { backgroundColor?: string } | undefined)?.backgroundColor ?? lightTokens[`${color}1`],
            ];

        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(kinds)("can be read in dark mode for %s", kind => {
        const { color, variant, style } = tagAppearance(kind, true);
        const [text, fill] = variant === "solid"
            ? ["#ffffff", color!]
            : [
                (style as { color?: string } | undefined)?.color ?? darkTokens[`${color}7`],
                (style as { backgroundColor?: string } | undefined)?.backgroundColor ?? darkTokens[`${color}1`],
            ];

        expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
    });
});
