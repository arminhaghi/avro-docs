import { theme } from "antd";
import { describe, expect, it } from "vitest";
import type { TypeKind } from "../schema/describe";
import { resolveColour } from "../testing/cssVariables";
import { contrast } from "../utils/contrast";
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

        expect(contrast(resolveColour(text, "light"), resolveColour(fill, "light"))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(kinds)("can be read in dark mode for %s", kind => {
        const { color, variant, style } = tagAppearance(kind, true);
        const [text, fill] = variant === "solid"
            ? ["#ffffff", color!]
            : [
                (style as { color?: string } | undefined)?.color ?? darkTokens[`${color}7`],
                (style as { backgroundColor?: string } | undefined)?.backgroundColor ?? darkTokens[`${color}1`],
            ];

        expect(contrast(resolveColour(text, "dark"), resolveColour(fill, "dark"))).toBeGreaterThanOrEqual(4.5);
    });
});
