/** Reads the colour variables of App.css, for tests: jsdom applies no stylesheet. */
import styles from "../App.css?raw";
import type { ThemeMode } from "../context/theme";

/** The variables set in the rule with exactly this selector. */
function declared(selector: string): [string, string][] {
    const body = styles.split(`\n${selector} {`)[1].split("}")[0];
    return Array.from(body.matchAll(/(--[a-z0-9-]+): ([^;]+);/g), ([, name, value]) => [name, value]);
}

const light = new Map(declared(":root"));
// The dark block only holds what differs.
const themes = { light, dark: new Map([...light, ...declared(":root[data-theme=\"dark\"]")]) };

/** The colour a value stands for in a theme: that of the variable it names, or else the value itself. */
export function resolveColour(value: string, mode: ThemeMode): string {
    const name = /^var\((--[a-z0-9-]+)\)$/.exec(value)?.[1];
    if (!name) {
        return value;
    }
    const next = themes[mode].get(name);
    if (next === undefined) {
        throw new Error(`App.css has no variable ${name}`);
    }
    return resolveColour(next, mode);
}
