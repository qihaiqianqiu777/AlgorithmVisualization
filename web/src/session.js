/**
 * 页面共享的状态和少量所有模块都会用到的读写。
 *
 * state 是唯一的运行时状态。files 是本地文件树，split 是分隔条比例，
 * dom 是 index.html 里那些固定节点。按页面拆开的模块不互相 import，
 * 需要别人的函数时走 api.js，这样不会绕成环。
 *
 * 播放不会在编译结束时自己开始。playing 只有播放按钮、空格和显式传入的 autoplay 会把它设为真。
 */

import { api } from "./api.js";
import { createArrayVisual, createGraphVisual } from "./algorithms.js";
import { BREAK_CLEAR, conditionMatches } from "./breakpoints.js";
import { loadFontSize } from "./editor-prefs.js";
import { loadFileStore, saveFileStore, updateSource } from "./files.js";
import { BUBBLE_SOURCE, syncGraphSource } from "./fluxa-runner.js";
import { compactGraph } from "./model.js";
import { sourceStamp } from "./share.js";
import { loadSplit } from "./split.js";

export const dom = {
    welcome: document.querySelector("#welcome"),
    stage: document.querySelector("#stage"),
    fileTree: document.querySelector("#file-tree"),
    tabs: document.querySelector("#tabs"),
    statusFile: document.querySelector("#status-file"),
    sidebar: document.querySelector("#sidebar"),
    tools: document.querySelector("#tools"),
    options: document.querySelector("#algo-options"),
    statusNode: document.querySelector("#status"),
    captionNode: document.querySelector("#caption"),
    legendNode: document.querySelector("#legend"),
    codeList: document.querySelector("#code-list"),
    statsNode: document.querySelector("#stats"),
    progressNode: document.querySelector("#progress"),
    stepLabel: document.querySelector("#step-label"),
    stepRange: document.querySelector("#step-range"),
    playButton: document.querySelector(".transport button[data-action=play]"),
    canvas: document.querySelector("#board"),
    speedInput: document.querySelector("#speed"),
    speedLabel: document.querySelector("#speed-label"),
    splitter: document.querySelector("#splitter"),
    dragGhost: document.querySelector("#drag-ghost"),
    codePanel: document.querySelector(".code-panel"),
    canvasPanel: document.querySelector(".canvas-panel"),
    varPanel: document.querySelector("#var-panel"),
    varSplit: document.querySelector("#var-split"),
    varList: document.querySelector("#var-list"),
    editorActions: document.querySelector("#editor-actions"),
    editorError: document.querySelector("#editor-error"),
    editorWrap: document.querySelector("#editor-wrap"),
    monacoHost: document.querySelector("#monaco"),
    codeHeading: document.querySelector("#code-heading"),
    workspace: document.querySelector(".workspace"),
    transportButtons: [...document.querySelectorAll(".transport button")],
};

export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const files = loadFileStore(localStorage);
export const split = loadSplit(localStorage);
// 文件拖拽跨了 explorer.js 和 layout.js，放在这里一起改。
export const flags = {
    suppressClick: false,
    fileDrag: null,
};

export const state = {
    // 当前打开的算法。null 表示还在首页，播放和绘图都先不做。
    algo: null,
    graph: null,
    array: null,
    // 播放进度。编译完成不会把 playing 设为真，只有播放按钮、空格或显式的 autoplay 会。
    ops: [],
    cursor: 0,
    playing: false,
    speed: 0.5,
    wait: 0,
    visual: null,
    prepared: false,
    tool: "add",
    pendingId: null,
    pointer: null,
    pointerPos: null,
    hoverId: null,
    message: "",
    lastTap: null,
    keep: null,
    codeAlgo: null,
    codeRanges: [],
    codeCollapsed: new Set(),
    codeFolds: new Map(),
    fontSize: loadFontSize(localStorage),
    chromeDirty: true,
    // 实时编辑。liveGeneration 用来丢掉已经过期的编译结果。
    liveError: null,
    liveKind: "array",
    liveTimer: 0,
    liveGeneration: 0,
    liveGraph: null,
    livePositions: null,
    liveVars: { locals: [], globals: [] },
    drawName: "",
    // 断点和条件。breakArmed 记住刚停过的那一步，避免同一步里重复停下。
    breakpoints: new Set(),
    breakArmed: BREAK_CLEAR,
    condition: "",
    conditionWas: false,
    hitThreshold: 1,
    hitCounter: 0,
    logOnly: false,
    watch: "",
    logs: [],
    compiling: false,
    shareBreakpoints: [],
    fileQuery: "",
    pendingEdit: null,
    userFileId: null,
    monaco: null,
    shareCode: "",
    shareToken: "",
    pendingLiveSource: "",
    liveStdin: "",
    liveStdout: "",
    callTree: [],
    showCallTree: false,
    showHeapTree: false,
    lineHits: {},
    compareId: "",
    compare: null,
    barDrag: null,
};

const CURSOR_KEY = "algviz.cursor.v1";
const CONDITION_KEY = "algviz.condition.v1";

function showingGraph() {
    if (state.algo?.id === "live") return state.liveKind === "graph";
    return state.algo?.kind === "graph";
}

function graphPage() {
    if (!state.algo || dom.stage.hidden) return false;
    if (state.algo.id === "live") return state.liveKind === "graph" && Boolean(state.graph);
    return state.algo.kind === "graph";
}

function sourceFor(fileId) {
    if (fileId) return files.files.find((file) => file.id === fileId)?.source ?? "";
    return files.live ?? BUBBLE_SOURCE;
}

function currentFileName() {
    if (!state.algo) return "欢迎";
    if (state.algo.id === "live") {
        if (state.userFileId) return files.files.find((file) => file.id === state.userFileId)?.name || "untitled.cpp";
        return "live.cpp";
    }
    return `${state.algo.id}.cpp`;
}

function persistEditor() {
    if (!state.monaco || state.algo?.id !== "live") return;
    updateSource(files, state.userFileId || "live", state.monaco.getValue());
    try { saveFileStore(files, localStorage); } catch { /* 隐私模式里写不进去时，这一次编辑只留在页面上。 */ }
}

function saveLivePositions() {
    if (!state.graph) return;
    state.livePositions = new Map(state.graph.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));
}

function applyLivePositions(graph) {
    if (!graph || !state.livePositions) return graph;
    for (const node of graph.nodes) {
        const saved = state.livePositions.get(node.id);
        if (saved) {
            node.x = saved.x;
            node.y = saved.y;
        }
    }
    return graph;
}

// 画布上的增删改写回 Monaco。写不回去就丢掉坐标缓存并重新编译，避免画面和代码各记一套节点。
function commitLiveGraph(message) {
    if (!state.graph || !state.monaco) return;
    compactGraph(state.graph);
    saveLivePositions();
    const result = syncGraphSource(state.monaco.getValue(), state.graph);
    if (!result.ok) {
        state.livePositions = null;
        api.compileLive(false);
        state.message = result.reason;
        api.markDirty();
        return;
    }
    state.editorLine = -1;
    state.monaco.setValue(result.source);
    persistEditor();
    api.compileLive(false);
    state.message = message || "图已写回代码，并重新运行。";
    api.markDirty();
}

function changedGraph(message) {
    if (state.algo?.id === "live") commitLiveGraph(message);
    else {
        state.message = message;
        invalidate();
    }
}

function freshVisual() {
    if (showingGraph()) return createGraphVisual();
    return createArrayVisual(state.array?.values || []);
}

// 播放中，或者已经离开第 0 步时，图和数组还绑着这一步，不能直接改。先重置，再执行 pendingEdit。
function editingLocked() {
    return state.playing || (state.prepared && state.cursor > 0);
}

// 把改动记在 pendingEdit 里。状态栏的「重置并应用」会先 reset，再跑这段。
function lockNotice(detail, apply) {
    const total = state.prepared ? state.ops.length : 0;
    state.message = `动画停在第 ${state.cursor} / ${total} 步，画面还绑着这一步，所以先不能改。${detail}`;
    state.pendingEdit = apply || null;
    api.markDirty();
}

function syncConditionWas() {
    const step = state.cursor > 0 ? state.ops[state.cursor - 1] : null;
    state.conditionWas = conditionMatches(state.condition, step?.vars || state.liveVars);
}

function cursorFileId() {
    if (state.algo?.id === "live") return state.userFileId || "live";
    return state.algo?.id || "";
}

// 同一份代码（sourceStamp 相同）刷新后可以回到上次停下的步。代码变了就不恢复。
function rememberCursor() {
    if (!state.prepared || !state.algo) return;
    try {
        const source = state.algo.id === "live" ? sourceFor(state.userFileId) : state.algo.id;
        localStorage.setItem(CURSOR_KEY, JSON.stringify({
            id: cursorFileId(),
            cursor: state.cursor,
            stamp: sourceStamp(source),
        }));
    } catch { /* 进度这次没记住。 */ }
}

function storedCursor(source) {
    try {
        const saved = JSON.parse(localStorage.getItem(CURSOR_KEY) || "null");
        if (!saved || saved.id !== cursorFileId()) return 0;
        if (saved.stamp !== sourceStamp(source)) return 0;
        return Number(saved.cursor) || 0;
    } catch {
        return 0;
    }
}

function loadCondition() {
    try {
        const saved = JSON.parse(localStorage.getItem(CONDITION_KEY) || "{}");
        state.condition = saved[cursorFileId()] || "";
    } catch {
        state.condition = "";
    }
    const input = document.querySelector("#condition");
    if (input && document.activeElement !== input) input.value = state.condition;
}

function saveCondition(value) {
    state.condition = value;
    try {
        const saved = JSON.parse(localStorage.getItem(CONDITION_KEY) || "{}");
        saved[cursorFileId()] = value;
        localStorage.setItem(CONDITION_KEY, JSON.stringify(saved));
    } catch { /* 条件这次没记住。 */ }
}

// 数据变了，旧的播放进度作废，回到第 0 步并停住。不会自己再播放。
function invalidate() {
    state.playing = false;
    state.wait = 0;
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
    state.visual = freshVisual();
    api.markDirty();
}

function metricsNow() {
    const rect = dom.canvas.getBoundingClientRect();
    const radius = rect.width < 720 ? 16 : 22;
    const pad = radius + 18;
    return { width: rect.width, height: rect.height, radius, pad };
}

Object.assign(api, {
    showingGraph,
    graphPage,
    sourceFor,
    currentFileName,
    persistEditor,
    saveLivePositions,
    applyLivePositions,
    commitLiveGraph,
    changedGraph,
    freshVisual,
    editingLocked,
    lockNotice,
    syncConditionWas,
    cursorFileId,
    rememberCursor,
    storedCursor,
    loadCondition,
    saveCondition,
    invalidate,
    metricsNow,
});
