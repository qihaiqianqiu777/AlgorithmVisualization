/**
 * 代码字号。存在 localStorage，刷新后还在。A− / A+ 和 Ctrl+滚轮都走这里。
 */

export const FONT_KEY = "algviz.font.v1";
export const FONT_MIN = 12;
export const FONT_MAX = 28;
export const FONT_STEP = 2;
export const FONT_DEFAULT = 14;

export function clampFontSize(value) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return FONT_DEFAULT;
    const stepped = Math.round(number / FONT_STEP) * FONT_STEP;
    return Math.min(FONT_MAX, Math.max(FONT_MIN, stepped));
}

export function loadFontSize(storage) {
    try {
        const raw = storage?.getItem?.(FONT_KEY);
        if (raw == null || raw === "") return FONT_DEFAULT;
        return clampFontSize(raw);
    } catch {
        return FONT_DEFAULT;
    }
}

export function saveFontSize(storage, size) {
    storage.setItem(FONT_KEY, String(clampFontSize(size)));
}
