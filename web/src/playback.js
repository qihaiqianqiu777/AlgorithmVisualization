/**
 * 播放控制：准备步骤、播放、暂停、单步、步过、步出、后退和重置。
 * 预制算法在这里直接跑；实时编辑要等 editor.js 编译出 ops。
 */

import { api } from "./api.js";
import { dom, reducedMotion, state } from "./session.js";
import {
    applyArrayStep,
    applyGraphStep,
    createArrayVisual,
    createGraphVisual,
    settleArraySwap,
} from "./algorithms.js";
import { BREAK_CLEAR, cursorAfter } from "./breakpoints.js";
import { CATALOG } from "./catalog.js";
import { createCompareState, replayCompareTo, stepCompareAt } from "./compare.js";
import {
    graphFromSample,
    randomInts,
    randomSortedUnique,
    toAlgoGraph,
} from "./model.js";

function makeArray(algo, keep) {
    const count = keep?.count ?? (algo.family === "sort" ? 10 : 12);
    if (keep?.values) {
        return {
            values: keep.values.slice(),
            count,
            target: keep.target ?? keep.values[Math.min(keep.values.length - 1, Math.floor(keep.values.length * 0.62))] ?? 0,
            windowSize: keep.windowSize ?? 4,
        };
    }
    if (algo.family === "binary") {
        const values = randomSortedUnique(count);
        return {
            values,
            count,
            target: values[Math.min(values.length - 1, Math.floor(values.length * 0.62))],
            windowSize: 4,
        };
    }
    return {
        values: randomInts(count),
        count,
        target: 0,
        windowSize: keep?.windowSize ?? 4,
    };
}

// 切算法会停掉上一轮播放和还没跑完的编译。实时编辑交给 openLive，预制算法在这里准备好数据。
function openAlgo(algo, keep = null) {
    clearTimeout(state.liveTimer);
    state.liveGeneration += 1;
    state.algo = algo;
    state.playing = false;
    state.wait = 0;
    state.tool = "add";
    state.pendingId = null;
    state.message = "";
    state.lastTap = null;
    state.codeAlgo = null;
    state.liveError = null;
    if (algo.family !== "sort" || state.compareId === algo.id) state.compareId = "";
    state.compare = null;
    if (algo.id === "live") {
        api.openLive();
        return;
    }
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
    state.liveKind = "array";
    api.setEditorMode(false);
    if (algo.kind === "graph") {
        state.graph = graphFromSample(algo.sample, {
            directed: algo.directed,
            weighted: algo.weighted,
        });
        state.array = null;
        state.visual = createGraphVisual();
    } else {
        state.graph = null;
        state.array = makeArray(algo, keep);
        state.visual = createArrayVisual(state.array.values);
    }
    document.title = `${algo.name} · 算法可视化`;
    prepare();
    api.renderStageChrome();
    api.markDirty();
}

function buildOps() {
    const algo = state.algo;
    if (algo.kind === "graph") return algo.run(toAlgoGraph(state.graph));
    if (algo.family === "binary") return algo.run(state.array.values, state.array.target);
    if (algo.family === "window") return algo.run(state.array.values, state.array.windowSize);
    return algo.run(state.array.values);
}

// 实时编辑还没编译好时，播放只会发起一次 compileLive(false)，编译结束也不会自己开播。
function prepare() {
    if (state.algo.id === "live") {
        if (!state.prepared) {
            if (!state.compiling) api.compileLive(false);
            return false;
        }
        return Boolean(!state.liveError && state.ops.length);
    }
    if (state.prepared) return state.ops.length > 0;
    if (state.algo.family === "sort" && state.compareId && state.compareId !== state.algo.id) {
        const secondary = CATALOG.find((item) => item.id === state.compareId && item.family === "sort");
        if (secondary) {
            state.compare = createCompareState(state.algo, secondary, state.array.values);
            const padded = state.compare.primary.ops.slice();
            while (padded.length < state.compare.maxSteps) {
                padded.push({ type: "Trace", cur: -1, next: -1, codeLine: -1, duration: 0.14, value: 0 });
            }
            state.ops = padded;
        } else {
            state.compare = null;
            state.ops = buildOps();
        }
    } else {
        state.compare = null;
        state.ops = buildOps();
    }
    state.cursor = 0;
    state.visual = api.freshVisual();
    state.prepared = true;
    api.markDirty();
    return state.ops.length > 0;
}

// 数组交换在播放时按速度拉长时间；跳转和导出时立刻落到结果上。
function applyOne(step, animate) {
    if (api.showingGraph()) {
        applyGraphStep(state.visual, step, state.algo.id, Boolean(state.graph?.directed));
        return;
    }
    if (state.compare) {
        stepCompareAt(state.compare, state.cursor, animate, state.speed, reducedMotion);
    }
    applyArrayStep(state.visual, step);
    if (!state.visual.swap) return;
    if (!animate || reducedMotion) {
        settleArraySwap(state.visual);
        return;
    }
    state.visual.swap.startedAt = performance.now();
    state.visual.swap.wall = (Math.max(step.duration || 0.2, 0.2) / state.speed) * 1000;
}

// 单步后退、拖动进度和步过都是整段重放，不靠反向操作。重放时不做交换动画。
function replayTo(cursor) {
    state.visual = api.freshVisual();
    if (state.compare) {
        replayCompareTo(state.compare, cursor);
        for (let index = 0; index < cursor; index += 1) {
            applyArrayStep(state.visual, state.ops[index]);
            settleArraySwap(state.visual);
        }
    } else {
        for (let index = 0; index < cursor; index += 1) applyOne(state.ops[index], false);
        if (!api.showingGraph()) settleArraySwap(state.visual);
    }
    state.cursor = cursor;
    state.breakArmed = BREAK_CLEAR;
    api.syncConditionWas();
    api.markDirty();
    api.rememberCursor();
}

function play() {
    if (!state.compiling) state.message = "";
    if (state.algo.id === "live" && state.liveError) {
        state.message = api.formatLiveError(state.liveError);
        api.markDirty();
        return;
    }
    if (!prepare()) {
        if (!state.compiling) state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        api.markDirty();
        return;
    }
    if (state.cursor >= state.ops.length) replayTo(0);
    state.breakArmed = BREAK_CLEAR;
    state.playing = true;
    state.wait = 0;
    api.markDirty();
}

function pause() {
    state.playing = false;
    state.wait = 0;
    api.markDirty();
}

function step() {
    state.message = "";
    if (state.playing) return;
    if (state.algo.id === "live" && state.liveError) {
        state.message = api.formatLiveError(state.liveError);
        api.markDirty();
        return;
    }
    if (!prepare()) {
        if (!state.compiling) state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        api.markDirty();
        return;
    }
    if (state.cursor >= state.ops.length) return;
    state.breakArmed = BREAK_CLEAR;
    applyOne(state.ops[state.cursor], true);
    state.cursor += 1;
    api.syncConditionWas();
    api.markDirty();
    api.rememberCursor();
}

function jumpBy(mode) {
    if (state.playing) return;
    if (!prepare()) return;
    const target = cursorAfter(state.ops, state.cursor, mode);
    replayTo(target);
}

function back() {
    if (state.playing || !state.prepared || state.cursor === 0) return;
    replayTo(state.cursor - 1);
}

function reset() {
    state.playing = false;
    state.wait = 0;
    state.message = "";
    state.pendingEdit = null;
    state.breakArmed = BREAK_CLEAR;
    state.hitCounter = 0;
    state.logs = [];
    if (!state.prepared) {
        state.visual = api.freshVisual();
        state.cursor = 0;
        api.syncConditionWas();
    } else {
        replayTo(0);
    }
    api.markDirty();
    api.rememberCursor();
}

Object.assign(api, {
    makeArray,
    openAlgo,
    buildOps,
    prepare,
    applyOne,
    replayTo,
    play,
    pause,
    step,
    jumpBy,
    back,
    reset,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
for (const button of dom.transportButtons) {
    button.addEventListener("click", () => {
        const action = button.dataset.action;
        if (action === "play") {
            if (state.playing) pause();
            else play();
        }
        if (action === "step") step();
        if (action === "over") jumpBy("over");
        if (action === "out") jumpBy("out");
        if (action === "backstep") back();
        if (action === "reset") reset();
    });
}

dom.stepRange.addEventListener("input", () => {
    api.seekTo(Number(dom.stepRange.value));
});

dom.speedInput.addEventListener("input", () => {
    state.speed = Number(dom.speedInput.value);
    dom.speedLabel.textContent = `${Number(state.speed.toFixed(2))}×`;
});

window.addEventListener("keydown", (event) => {
    if (dom.stage.hidden) return;
    // Ctrl/Cmd + S：拦截浏览器保存网页弹窗，实时编辑下立刻落盘并重编译
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (state.algo?.id === "live") {
            api.persistEditor();
            api.compileLive(false);
            state.message = "已保存到本地并重新计算步骤。";
            api.markDirty();
        }
        return;
    }
    // F10 步过、Shift+F11 步出（在编辑器聚焦时也可用）
    if (event.key === "F10" && state.algo?.id === "live") {
        event.preventDefault();
        jumpBy("over");
        return;
    }
    if (event.key === "F11" && event.shiftKey && state.algo?.id === "live") {
        event.preventDefault();
        jumpBy("out");
        return;
    }
    // 兼容 CodeMirror 6 的 contenteditable，防止敲代码时空格或 R 误触播放/重置
    if (event.target.closest("input, select, textarea, [contenteditable='true'], .cm-editor")) return;
    if (event.code === "Space") {
        event.preventDefault();
        if (state.playing) pause();
        else play();
    } else if (event.code === "ArrowRight") {
        event.preventDefault();
        pause();
        step();
    } else if (event.code === "ArrowLeft") {
        event.preventDefault();
        pause();
        back();
    } else if (event.key === "Home") {
        event.preventDefault();
        reset();
    } else if (event.key === "End" && state.ops.length) {
        event.preventDefault();
        pause();
        api.seekTo(state.ops.length);
    } else if (event.key === "r" || event.key === "R") {
        reset();
    }
});
