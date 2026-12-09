export function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export function metricsFor(width, height) {
    const radius = width < 720 ? 16 : 22;
    const pad = radius + 18;
    return { width, height, radius, pad };
}

export function toPx(point, metrics) {
    const spanX = Math.max(1, metrics.width - metrics.pad * 2);
    const spanY = Math.max(1, metrics.height - metrics.pad * 2);
    return {
        x: metrics.pad + point.x * spanX,
        y: metrics.pad + point.y * spanY,
    };
}

export function toNorm(px, py, metrics) {
    const spanX = Math.max(1, metrics.width - metrics.pad * 2);
    const spanY = Math.max(1, metrics.height - metrics.pad * 2);
    return {
        x: clamp((px - metrics.pad) / spanX, 0, 1),
        y: clamp((py - metrics.pad) / spanY, 0, 1),
    };
}

export function autoWeight(a, b, metrics) {
    const left = toPx(a, metrics);
    const right = toPx(b, metrics);
    return Math.max(1, Math.round(Math.hypot(right.x - left.x, right.y - left.y) / 46));
}
