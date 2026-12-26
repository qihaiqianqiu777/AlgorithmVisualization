/**
 * 画布刷新、播放时钟、断点停下、监视表达式。
 * markDirty 只是要下一帧把画面和播放条再画一遍，不会开始播放。
 */

import { api } from "./api.js";
import {
    dom,
    files,
    reducedMotion,
    state,
} from "./session.js";
import {
    BREAK_CLEAR,
    advanceHit,
    conditionEdge,
    conditionError,
    conditionMatches,
    evaluateExpression,
} from "./breakpoints.js";
import {
    compareSettled,
    compareSwapBusy,
} from "./compare.js";
import {
    drawArray,
    drawCallTree,
    drawCompareArrays,
    drawGraph,
    drawHeapTree,
    drawStructures,
    drawTable,
    prepareCanvas,
    visualsSettled,
} from "./draw.js";
import { saveFileStore } from "./files.js";
import { canvasMode } from "./fluxa-runner.js";

let frameHandle = 0;

function markDirty() {
    state.chromeDirty = true;
    ensureFrame();
}

function ensureFrame() {
    if (frameHandle) return;
    frameHandle = requestAnimationFrame(frame);
}

// 画面按类型分：二维表、图、一维柱子，下面再挂队列、栈和其他 vector。
function paintBoard(ctx, width, height, now) {
    if (state.algo.family === "sort" && state.compare) {
        drawCompareArrays(ctx, width, height, state.compare, state.cursor, now);
        return;
    }
    if (state.algo.id === "live" && state.showCallTree) {
        const curStep = state.cursor > 0 ? state.ops[state.cursor - 1] : null;
        drawCallTree(ctx, width, height, state.callTree, state.cursor, curStep?.activeCallId ?? -1);
        return;
    }
    const mode = canvasMode({
        algoId: state.algo.id,
        algoKind: state.algo.kind,
        liveKind: state.liveKind,
    });
    const structures = api.currentStructures();
    const table = mode === "table" ? api.currentTable() : null;
    const barCount = state.visual?.display?.length || state.array?.values?.length || 0;
    const share = mode === "graph" || Boolean(table) || barCount;
    const band = share && structures.length ? Math.min(height * 0.36, 24 + structures.length * 52) : 0;
    const mainHeight = Math.max(40, height - band);
    if (mode === "table") {
        drawTable(ctx, width, mainHeight, table || { name: state.drawName, rows: [] }, now);
    } else if (mode === "graph" && state.graph) {
        drawGraph(ctx, width, mainHeight, {
            model: state.graph,
            visual: state.visual,
            pendingId: state.pendingId,
            pointer: state.pendingId != null ? state.pointerPos : null,
            hoverId: state.hoverId,
            directed: state.graph.directed,
            weighted: Boolean(state.algo.weighted) && state.algo.id !== "live",
            showDistance: state.algo.id === "dijkstra",
        }, now);
    } else if (barCount) {
        if (state.algo?.id === "live" && state.showHeapTree) {
            drawHeapTree(ctx, width, mainHeight, state.visual, now, state.liveVars);
        } else {
            drawArray(ctx, width, mainHeight, state.visual, now, state.algo?.id === "live" ? state.liveVars : null);
        }
    } else if (!structures.length) {
        drawArray(ctx, width, height, state.visual, now, state.algo?.id === 'live' ? state.liveVars : null);
    }
    if (structures.length) {
        ctx.save();
        if (band) ctx.translate(0, mainHeight);
        drawStructures(ctx, width, band || height, structures, now);
        ctx.restore();
    }
}

function swapBusy(now) {
    const swap = state.visual?.swap;
    if (!swap?.startedAt) return false;
    return now - swap.startedAt < Math.max(1, swap.wall || 1);
}

// 播放时钟。一轮最多连推 30 步，避免同一步耗时异常时把页面卡住。图模式暂停时仍会重绘，悬停才跟得上鼠标。
function frame(now) {
    frameHandle = 0;
    if (dom.stage.hidden || !state.algo) return;
    if (!frame.last) frame.last = now;
    const dt = Math.min(0.05, (now - frame.last) / 1000);
    frame.last = now;
    if (state.playing) {
        state.wait -= dt;
        let guard = 0;
        while (state.playing && state.wait <= 0 && guard < 30) {
            guard += 1;
            if (state.cursor >= state.ops.length) {
                state.playing = false;
                markDirty();
                break;
            }
            const step = state.ops[state.cursor];
            api.applyOne(step, true);
            state.cursor += 1;
            state.wait += Math.max(step.duration || 0.15, 0.12) / state.speed;
            markDirty();
            if (stopAtBreakpoint(step, state.cursor - 1)) break;
        }
    }
    const mode = canvasMode({
        algoId: state.algo.id,
        algoKind: state.algo.kind,
        liveKind: state.liveKind,
    });
    const hot = (state.visual?.highlights?.length || 0) > 0 || state.visual?.nodeState?.size;
    const cmpBusy = compareSwapBusy(state.compare, now) || !compareSettled(state.compare);
    const looping = state.playing || swapBusy(now) || !visualsSettled(state.visual) || cmpBusy || (!reducedMotion && (hot || mode === "graph"));
    if (looping) frameHandle = requestAnimationFrame(frame);
    if (!state.chromeDirty && !swapBusy(now) && visualsSettled(state.visual) && !cmpBusy && mode !== "graph") return;
    const view = prepareCanvas(dom.canvas);
    paintBoard(view.ctx, view.width, view.height, now);
    if (state.chromeDirty) {
        api.renderTransport();
        state.chromeDirty = false;
    }
}

// 进度条和步骤表都走这里。拖动时先暂停，再重放到那一步。
function seekTo(cursor) {
    if (state.playing) api.pause();
    if (!state.prepared && !api.prepare()) return;
    const target = Math.max(0, Math.min(state.ops.length, cursor));
    api.replayTo(target);
}

// 条件断点看的是从假变真的边沿，避免条件一直成立时每一步都停。行断点优先于「只记录」。
function stopAtBreakpoint(step, stepIndex) {
    const vars = step?.vars || state.liveVars;
    const conditionHit = conditionEdge(state.condition, state.conditionWas, vars);
    state.conditionWas = conditionMatches(state.condition, vars);
    const line = (step?.codeLine ?? -1) + 1;
    const lineHit = state.algo?.id === "live" && line >= 1 && state.breakpoints.has(line);
    if (!lineHit && !conditionHit) {
        state.breakArmed = BREAK_CLEAR;
        return false;
    }
    const decision = advanceHit({
        counter: state.hitCounter,
        threshold: state.hitThreshold,
        logOnly: state.logOnly && conditionHit && !lineHit,
        armed: state.breakArmed,
        stepIndex,
    });
    state.hitCounter = decision.counter;
    state.breakArmed = decision.armed;
    if (decision.log) {
        state.logs = [...state.logs, `第 ${stepIndex + 1} 步条件成立，第 ${decision.counter} 次`].slice(-8);
        markDirty();
        return false;
    }
    if (!decision.stop) return false;
    state.playing = false;
    state.wait = 0;
    state.message = lineHit
        ? `停在第 ${line} 行的断点。`
        : `条件第 ${decision.counter} 次成立，先停在这里。`;
    api.rememberCursor();
    return true;
}

function paintWatch(vars) {
    const node = document.querySelector("#watch-value");
    if (!node) return;
    if (!state.watch.trim()) {
        node.textContent = "";
        return;
    }
    const result = evaluateExpression(state.watch, vars);
    node.textContent = result.ok ? `监视 ${state.watch} = ${formatWatch(result.value)}` : result.error;
}

function formatWatch(value) {
    if (Array.isArray(value)) return `[${value.join(", ")}]`;
    if (value == null) return "没有这个值";
    return String(value);
}

function rememberBreakpoints(lines) {
    const id = state.userFileId || "live";
    files.breakpoints[id] = lines;
    state.breakpoints = new Set(lines);
    try { saveFileStore(files, localStorage); } catch { /* 断点这次没写进本地存储。 */ }
}

function restoreBreakpoints() {
    const id = state.userFileId || "live";
    const lines = state.shareBreakpoints?.length ? state.shareBreakpoints : (files.breakpoints[id] || []);
    if (state.shareBreakpoints?.length) {
        files.breakpoints[id] = lines;
        state.shareBreakpoints = [];
        try { saveFileStore(files, localStorage); } catch { /* 分享里的断点这次没存下。 */ }
    }
    state.breakpoints = new Set(lines);
    state.breakArmed = BREAK_CLEAR;
    state.monaco?.setBreakpoints(lines);
    api.loadCondition();
}

function formatLiveError(error) {
    if (!error) return "";
    if (error.line > 0 && !String(error.message).startsWith("第")) {
        return `第 ${error.line} 行：${error.message}`;
    }
    return error.message;
}

Object.assign(api, {
    markDirty,
    ensureFrame,
    paintBoard,
    swapBusy,
    frame,
    seekTo,
    stopAtBreakpoint,
    paintWatch,
    formatWatch,
    rememberBreakpoints,
    restoreBreakpoints,
    formatLiveError,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
document.querySelector("#condition")?.addEventListener("input", (event) => {
    api.saveCondition(event.target.value);
    state.hitCounter = 0;
    const note = document.querySelector("#condition-note");
    if (note) note.textContent = conditionError(state.condition);
    api.syncConditionWas();
});
document.querySelector("#hit-count")?.addEventListener("change", (event) => {
    state.hitThreshold = Math.max(1, Number(event.target.value) || 1);
    state.hitCounter = 0;
});
document.querySelector("#log-only")?.addEventListener("change", (event) => {
    state.logOnly = event.target.checked;
});
document.querySelector("#watch")?.addEventListener("input", (event) => {
    state.watch = event.target.value;
    markDirty();
});
