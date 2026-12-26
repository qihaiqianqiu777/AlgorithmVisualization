/**
 * 双算法并排对比模式（支持冒泡 / 选择 / 插入排序在同一组数组上同步步进）。
 */

import { applyArrayStep, createArrayVisual, settleArraySwap } from "./algorithms.js";

export const COMPARE_ALGOS = ["bubble", "selection", "insertion"];

export function createCompareState(primaryAlgo, secondaryAlgo, values) {
    const base = (values || []).slice();
    const primaryOps = primaryAlgo.run(base);
    const secondaryOps = secondaryAlgo.run(base);
    return {
        values: base,
        primary: {
            algo: primaryAlgo,
            ops: primaryOps,
            visual: createArrayVisual(base),
        },
        secondary: {
            algo: secondaryAlgo,
            ops: secondaryOps,
            visual: createArrayVisual(base),
        },
        maxSteps: Math.max(primaryOps.length, secondaryOps.length),
    };
}

function applySide(side, step, animate, speed, reducedMotion) {
    if (!step) return;
    applyArrayStep(side.visual, step);
    if (!side.visual.swap) return;
    if (!animate || reducedMotion) {
        settleArraySwap(side.visual);
        return;
    }
    side.visual.swap.startedAt = performance.now();
    side.visual.swap.wall = (Math.max(step.duration || 0.2, 0.2) / Math.max(0.1, speed)) * 1000;
}

export function stepCompareAt(compare, index, animate, speed, reducedMotion) {
    if (!compare) return;
    applySide(compare.primary, compare.primary.ops[index], animate, speed, reducedMotion);
    applySide(compare.secondary, compare.secondary.ops[index], animate, speed, reducedMotion);
}

export function replayCompareTo(compare, cursor) {
    if (!compare) return;
    compare.primary.visual = createArrayVisual(compare.values);
    compare.secondary.visual = createArrayVisual(compare.values);
    const limit = Math.max(0, Math.min(compare.maxSteps, cursor));
    for (let i = 0; i < limit; i += 1) {
        if (i < compare.primary.ops.length) {
            applyArrayStep(compare.primary.visual, compare.primary.ops[i]);
            settleArraySwap(compare.primary.visual);
        }
        if (i < compare.secondary.ops.length) {
            applyArrayStep(compare.secondary.visual, compare.secondary.ops[i]);
            settleArraySwap(compare.secondary.visual);
        }
    }
}

export function compareSettled(compare) {
    if (!compare) return true;
    const settled = (v) => {
        if (!v?.display?.length || !v.shown || v.shown.length !== v.display.length) return true;
        return v.shown.every((val, idx) => Math.abs(val - Number(v.display[idx])) < 0.35);
    };
    return settled(compare.primary.visual) && settled(compare.secondary.visual);
}

export function compareSwapBusy(compare, now) {
    if (!compare) return false;
    const busy = (v) => Boolean(v?.swap?.startedAt && now - v.swap.startedAt < Math.max(1, v.swap.wall || 1));
    return busy(compare.primary.visual) || busy(compare.secondary.visual);
}
