/**
 * 代码区和画面之间的比例，以及变量区高度。桌面和窄屏各记一份，双击恢复默认。
 */

export const SPLIT_KEY = "algviz.split.v1";
export const DEFAULT_SPLIT = { desktop: 0.4, mobile: 0.5, vars: 0.32 };

export function clampVars(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return DEFAULT_SPLIT.vars;
    return Math.min(0.62, Math.max(0.16, number));
}

function clampRatio(value, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(0.8, Math.max(0.2, number));
}

export function clampShare(share, total, min) {
    const size = Number(total);
    const edge = Number(min);
    if (!Number.isFinite(size) || size <= edge * 2) return 0.5;
    const pixels = Math.max(edge, Math.min(size - edge, Number(share) * size));
    return pixels / size;
}

export function shareFromPointer({ start, size, client, codeFirst, min }) {
    const span = Number(size);
    if (!Number.isFinite(span) || span <= 0) return 0.5;
    const offset = Number(client) - Number(start);
    const raw = codeFirst ? offset / span : (span - offset) / span;
    return clampShare(raw, span, min);
}

export function loadSplit(storage) {
    try {
        const data = JSON.parse(storage.getItem(SPLIT_KEY) || "");
        return {
            desktop: clampRatio(data?.desktop, DEFAULT_SPLIT.desktop),
            mobile: clampRatio(data?.mobile, DEFAULT_SPLIT.mobile),
            vars: clampVars(data?.vars),
        };
    } catch {
        return { ...DEFAULT_SPLIT };
    }
}

export function saveSplit(storage, split) {
    storage.setItem(SPLIT_KEY, JSON.stringify({
        desktop: clampRatio(split.desktop, DEFAULT_SPLIT.desktop),
        mobile: clampRatio(split.mobile, DEFAULT_SPLIT.mobile),
        vars: clampVars(split.vars),
    }));
}
