const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * Validates and normalizes a `#RGB` or `#RRGGBB` hex color string into uppercase `#RRGGBB`.
 */
export function sanitizeHexColor(raw: string | null | undefined): string | null {
    if (typeof raw !== "string") {
        return null;
    }
    const trimmed = raw.trim();
    if (!HEX_COLOR_RE.test(trimmed)) {
        return null;
    }
    if (trimmed.length === 4) {
        const r = trimmed[1]!;
        const g = trimmed[2]!;
        const b = trimmed[3]!;
        return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return trimmed.toUpperCase();
}

function linearizeChannel(channel: number): number {
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number | null {
    const normalized = sanitizeHexColor(hex);
    if (!normalized) {
        return null;
    }
    const r = Number.parseInt(normalized.slice(1, 3), 16) / 255;
    const g = Number.parseInt(normalized.slice(3, 5), 16) / 255;
    const b = Number.parseInt(normalized.slice(5, 7), 16) / 255;
    return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

function contrastRatio(lumA: number, lumB: number): number {
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Computes an accessible foreground color (WCAG 2.1 contrast ratio)
 * for text rendered on top of the given hex background color.
 */
export function getAccessibleOnColor(
    hex: string,
    options: { readonly darkColor?: string; readonly lightColor?: string } = {},
): string {
    const darkColor = options.darkColor ?? "#1D1D1B";
    const lightColor = options.lightColor ?? "#F6F6F6";
    const bgLuminance = relativeLuminance(hex);
    if (bgLuminance === null) {
        return lightColor;
    }
    const darkLuminance = relativeLuminance(darkColor);
    const lightLuminance = relativeLuminance(lightColor);
    if (darkLuminance === null || lightLuminance === null) {
        return bgLuminance > 0.179 ? darkColor : lightColor;
    }
    return contrastRatio(bgLuminance, darkLuminance) >= contrastRatio(bgLuminance, lightLuminance)
        ? darkColor
        : lightColor;
}

/**
 * Validates that a URL is an `http:` or `https:` URL (or matches an allowed relative path pattern),
 * preventing `javascript:` / `data:` XSS injection.
 */
export function sanitizeHttpUrl(
    raw: string | null | undefined,
    allowedRelativePatterns: readonly RegExp[] = [],
): string | null {
    if (typeof raw !== "string") {
        return null;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return null;
    }
    for (const pattern of allowedRelativePatterns) {
        if (pattern.test(trimmed)) {
            return trimmed;
        }
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.toString();
        }
        return null;
    } catch {
        return null;
    }
}
