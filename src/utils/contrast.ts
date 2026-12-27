/** Relative luminance and contrast as WCAG defines them, of colours written #rrggbb. */
const luminance = (hex: string): number => {
    const [red, green, blue] = [1, 3, 5]
        .map(start => parseInt(hex.slice(start, start + 2), 16) / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

export const contrast = (one: string, other: string): number => {
    const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (light + 0.05) / (dark + 0.05);
};
