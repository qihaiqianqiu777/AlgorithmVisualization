import {
    applyArrayStep,
    applyGraphStep,
    createArrayVisual,
    createGraphVisual,
    describeOp,
    edgeId,
    runBubble,
    settleArraySwap,
} from "./algorithms.js";
import {
    BREAK_CLEAR,
    advanceHit,
    conditionEdge,
    conditionError,
    conditionMatches,
    considerBreakpoint,
    cursorAfter,
    evaluateExpression,
} from "./breakpoints.js";
import { CATALOG, COMPLEXITY, GROUPS, LIVE_ALGO, findAlgo } from "./catalog.js";
import { decodeSource, parseRoute, shareHash, sourceStamp } from "./share.js";
import { liveLegend, presentCode } from "./cpp-view.js";
import { drawArray, drawGraph, drawStructures, drawTable, hitEdge, hitNode, prepareCanvas, visualsSettled } from "./draw.js";
import { encodeGif } from "./gif.js";
import {
    createGroup,
    createUserFile,
    deleteGroup,
    deleteUserFile,
    downloadFileName,
    groupOf,
    importSource,
    matchesFileQuery,
    loadFileStore,
    moveFile,
    payloadForDownload,
    renameGroup,
    renameUserFile,
    saveFileStore,
    updateSource,
} from "./files.js";
import { toNorm } from "./geometry.js";
import { BUBBLE_SOURCE, LiveCodeError, QUEUE_BFS_SOURCE, STACK_DFS_SOURCE, canvasMode, drawSpecFromSource, previewTable, runLiveCode, syncGraphSource } from "./fluxa-runner.js";
import { FONT_MAX, FONT_MIN, FONT_STEP, clampFontSize, loadFontSize, saveFontSize } from "./editor-prefs.js";
import { expandAround, foldRanges, hiddenLines } from "./fold.js";
import { DEFAULT_SPLIT, clampShare, clampVars, loadSplit, saveSplit, shareFromPointer } from "./split.js";
import {
    addEdge,
    addNode,
    compactGraph,
    emptyGraph,
    graphFromSample,
    moveNode,
    parseIntList,
    randomInts,
    randomSortedUnique,
    removeEdge,
    removeNode,
    toAlgoGraph,
} from "./model.js";

const welcome = document.querySelector("#welcome");
const stage = document.querySelector("#stage");
const fileTree = document.querySelector("#file-tree");
const tabs = document.querySelector("#tabs");
const statusFile = document.querySelector("#status-file");
const sidebar = document.querySelector("#sidebar");
const tools = document.querySelector("#tools");
const options = document.querySelector("#algo-options");
const statusNode = document.querySelector("#status");
const captionNode = document.querySelector("#caption");
const legendNode = document.querySelector("#legend");
const codeList = document.querySelector("#code-list");
const statsNode = document.querySelector("#stats");
const progressNode = document.querySelector("#progress");
const stepLabel = document.querySelector("#step-label");
const stepRange = document.querySelector("#step-range");
const playButton = document.querySelector(".transport button[data-action=play]");
const canvas = document.querySelector("#board");
const speedInput = document.querySelector("#speed");
const speedLabel = document.querySelector("#speed-label");
const transportButtons = [...document.querySelectorAll(".transport button")];

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const files = loadFileStore(localStorage);
const split = loadSplit(localStorage);
const splitter = document.querySelector("#splitter");
const dragGhost = document.querySelector("#drag-ghost");
const codePanel = document.querySelector(".code-panel");
const canvasPanel = document.querySelector(".canvas-panel");
let suppressClick = false;
let fileDrag = null;
const varPanel = document.querySelector("#var-panel");
const varSplit = document.querySelector("#var-split");
const varList = document.querySelector("#var-list");
const editorActions = document.querySelector("#editor-actions");

const state = {
    algo: null,
    graph: null,
    array: null,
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
    liveError: null,
    liveKind: "array",
    liveTimer: 0,
    liveGeneration: 0,
    liveGraph: null,
    livePositions: null,
    liveVars: { locals: [], globals: [] },
    drawName: "",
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
};

const editorError = document.querySelector("#editor-error");
const editorWrap = document.querySelector("#editor-wrap");
const monacoHost = document.querySelector("#monaco");
const codeHeading = document.querySelector("#code-heading");
const workspace = document.querySelector(".workspace");

function showingGraph() {
    if (state.algo?.id === "live") return state.liveKind === "graph";
    return state.algo?.kind === "graph";
}

function graphPage() {
    if (!state.algo || stage.hidden) return false;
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

function commitLiveGraph(message) {
    if (!state.graph || !state.monaco) return;
    compactGraph(state.graph);
    saveLivePositions();
    const result = syncGraphSource(state.monaco.getValue(), state.graph);
    if (!result.ok) {
        state.livePositions = null;
        compileLive(false);
        state.message = result.reason;
        markDirty();
        return;
    }
    state.editorLine = -1;
    state.monaco.setValue(result.source);
    persistEditor();
    compileLive(false);
    state.message = message || "图已写回代码，并重新运行。";
    markDirty();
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

function editingLocked() {
    return state.playing || (state.prepared && state.cursor > 0);
}

function lockNotice(detail, apply) {
    const total = state.prepared ? state.ops.length : 0;
    state.message = `动画停在第 ${state.cursor} / ${total} 步，画面还绑着这一步，所以先不能改。${detail}`;
    state.pendingEdit = apply || null;
    markDirty();
}

function syncConditionWas() {
    const step = state.cursor > 0 ? state.ops[state.cursor - 1] : null;
    state.conditionWas = conditionMatches(state.condition, step?.vars || state.liveVars);
}

const CURSOR_KEY = "algviz.cursor.v1";
const CONDITION_KEY = "algviz.condition.v1";

function cursorFileId() {
    if (state.algo?.id === "live") return state.userFileId || "live";
    return state.algo?.id || "";
}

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

function invalidate() {
    state.playing = false;
    state.wait = 0;
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
    state.visual = freshVisual();
    markDirty();
}

function metricsNow() {
    const rect = canvas.getBoundingClientRect();
    const radius = rect.width < 720 ? 16 : 22;
    const pad = radius + 18;
    return { width: rect.width, height: rect.height, radius, pad };
}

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
    if (algo.id === "live") {
        openLive();
        return;
    }
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
    state.liveKind = "array";
    setEditorMode(false);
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
    renderStageChrome();
    markDirty();
}

function buildOps() {
    const algo = state.algo;
    if (algo.kind === "graph") return algo.run(toAlgoGraph(state.graph));
    if (algo.family === "binary") return algo.run(state.array.values, state.array.target);
    if (algo.family === "window") return algo.run(state.array.values, state.array.windowSize);
    return algo.run(state.array.values);
}

function prepare() {
    if (state.algo.id === "live") {
        if (!state.prepared) {
            if (!state.compiling) compileLive(false);
            return false;
        }
        return Boolean(!state.liveError && state.ops.length);
    }
    if (state.prepared) return state.ops.length > 0;
    state.ops = buildOps();
    state.cursor = 0;
    state.visual = freshVisual();
    state.prepared = true;
    markDirty();
    return state.ops.length > 0;
}

function applyOne(step, animate) {
    if (showingGraph()) {
        applyGraphStep(state.visual, step, state.algo.id, Boolean(state.graph?.directed));
        return;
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

function replayTo(cursor) {
    state.visual = freshVisual();
    for (let index = 0; index < cursor; index += 1) applyOne(state.ops[index], false);
    if (!showingGraph()) settleArraySwap(state.visual);
    state.cursor = cursor;
    state.breakArmed = BREAK_CLEAR;
    syncConditionWas();
    markDirty();
    rememberCursor();
}

function play() {
    if (!state.compiling) state.message = "";
    if (state.algo.id === "live" && state.liveError) {
        state.message = formatLiveError(state.liveError);
        markDirty();
        return;
    }
    if (!prepare()) {
        if (!state.compiling) state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        markDirty();
        return;
    }
    if (state.cursor >= state.ops.length) replayTo(0);
    state.breakArmed = BREAK_CLEAR;
    state.playing = true;
    state.wait = 0;
    markDirty();
}

function pause() {
    state.playing = false;
    state.wait = 0;
    markDirty();
}

function step() {
    state.message = "";
    if (state.playing) return;
    if (state.algo.id === "live" && state.liveError) {
        state.message = formatLiveError(state.liveError);
        markDirty();
        return;
    }
    if (!prepare()) {
        if (!state.compiling) state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        markDirty();
        return;
    }
    if (state.cursor >= state.ops.length) return;
    state.breakArmed = BREAK_CLEAR;
    applyOne(state.ops[state.cursor], true);
    state.cursor += 1;
    syncConditionWas();
    markDirty();
    rememberCursor();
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
        state.visual = freshVisual();
        state.cursor = 0;
        syncConditionWas();
    } else {
        replayTo(0);
    }
    markDirty();
    rememberCursor();
}

function fileButton(id, filename, live) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "file";
    button.dataset.file = id;
    const icon = document.createElement("span");
    icon.className = live ? "file-icon is-live" : "file-icon";
    const name = document.createElement("span");
    name.textContent = filename;
    button.append(icon, name);
    button.addEventListener("pointerdown", (event) => startFileDrag(event, id, filename));
    button.addEventListener("click", (event) => {
        if (suppressClick) {
            event.preventDefault();
            return;
        }
        openFile(id);
    });
    return button;
}

function openFile(id) {
    location.hash = String(id).startsWith("u") ? `#/file/${id}` : `#/${id}`;
}

function renderWelcome() {
    const root = document.querySelector("#welcome-list");
    root.replaceChildren();
    const doc = document.createElement("div");
    doc.className = "welcome-doc";
    const title = document.createElement("h1");
    title.textContent = "算法可视化";
    const lead = document.createElement("p");
    lead.textContent = "在浏览器里写 C++，看算法一步一步走。不用安装，不用上传。";
    doc.append(title, lead);

    const actions = document.createElement("div");
    actions.className = "welcome-actions";
    const primary = document.createElement("button");
    primary.type = "button";
    primary.className = "welcome-primary";
    primary.textContent = "写一段 C++ 看看";
    primary.addEventListener("click", () => openFile("live"));
    const secondary = document.createElement("button");
    secondary.type = "button";
    secondary.className = "welcome-secondary";
    secondary.textContent = "先看冒泡排序";
    secondary.addEventListener("click", () => openFile("bubble"));
    actions.append(primary, secondary);
    doc.append(actions);

    const steps = document.createElement("ol");
    steps.className = "welcome-steps";
    for (const text of ["写一段 C++", "停手后画面按代码重算", "点播放，看它一步一步走"]) {
        const item = document.createElement("li");
        item.textContent = text;
        steps.append(item);
    }
    doc.append(steps);

    const how = document.createElement("section");
    how.className = "welcome-block";
    const howLabel = document.createElement("h2");
    howLabel.className = "welcome-label";
    howLabel.textContent = "图和快捷键";
    const touch = window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 860px)").matches;
    const graphNote = document.createElement("p");
    graphNote.textContent = touch
        ? "图算法：点上方「连线」，再依次点两个节点。双击孤立节点或边会删掉。"
        : "图算法：空白处点一下加节点，右键依次点两个节点连线。双击孤立节点或边会删掉。拖拽可以移动。";
    const playNote = document.createElement("p");
    playNote.textContent = "空格播放或暂停，左右方向键单步，R 重置。点行号左侧放断点。Ctrl+F 在编辑器里查找。";
    how.append(howLabel, graphNote, playNote);
    doc.append(how);
    root.append(doc);
}

function welcomeRow(id, filename, description) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "welcome-row";
    const icon = document.createElement("span");
    icon.className = id === "live" ? "file-icon is-live" : "file-icon";
    const file = document.createElement("span");
    file.className = "welcome-file";
    file.textContent = filename;
    const desc = document.createElement("span");
    desc.className = "welcome-desc";
    desc.textContent = description;
    button.append(icon, file, desc);
    button.addEventListener("click", () => openFile(id));
    return button;
}

function treeEntries() {
    return [
        { id: "live", name: "live.cpp", builtin: true },
        ...CATALOG.map((algo) => ({ id: algo.id, name: `${algo.id}.cpp`, builtin: true })),
        ...files.files.map((file) => ({ id: file.id, name: file.name, builtin: false })),
    ];
}

function entriesIn(groupId) {
    return treeEntries().filter((entry) => groupOf(files, entry.id) === groupId && matchesFileQuery(entry.name, state.fileQuery));
}

function groupTitle(groupId) {
    if (groupId === "top") return "顶部";
    if (groupId === "mine") return "我的文件";
    return GROUPS.find((group) => group.id === groupId)?.title
        || files.groups.find((group) => group.id === groupId)?.title
        || groupId;
}

function renderFileTree() {
    fileTree.replaceChildren();
    const actions = document.createElement("div");
    actions.className = "sidebar-actions";
    const create = document.createElement("button");
    create.type = "button";
    create.className = "sidebar-action";
    create.textContent = "新建文件";
    create.addEventListener("click", () => createAndOpenFile());
    const addGroup = document.createElement("button");
    addGroup.type = "button";
    addGroup.className = "sidebar-action";
    addGroup.textContent = "新建栏目";
    addGroup.addEventListener("click", () => beginNewGroup(actions));
    const openLocal = document.createElement("button");
    openLocal.type = "button";
    openLocal.className = "sidebar-action";
    openLocal.textContent = "打开本地文件";
    openLocal.addEventListener("click", () => document.querySelector("#open-cpp").click());
    actions.append(create, addGroup, openLocal);
    const search = document.createElement("input");
    search.type = "search";
    search.className = "file-search";
    search.placeholder = "筛选算法或文件";
    search.value = state.fileQuery;
    search.setAttribute("aria-label", "筛选算法或文件");
    search.addEventListener("input", () => {
        state.fileQuery = search.value;
        const caret = search.selectionStart;
        renderFileTree();
        const next = fileTree.querySelector(".file-search");
        next?.focus();
        if (caret != null) next?.setSelectionRange(caret, caret);
    });
    fileTree.append(actions, search);
    fileTree.append(renderFolder("top"));
    fileTree.append(renderFolder("mine"));
    for (const group of GROUPS) fileTree.append(renderFolder(group.id));
    for (const group of files.groups) fileTree.append(renderFolder(group.id, true));
}

function renderFolder(groupId, custom = false) {
    const folder = document.createElement("div");
    folder.className = groupId === "top" ? "top-drop" : "folder";
    folder.dataset.group = groupId;
    if (groupId !== "top") {
        const head = document.createElement("div");
        head.className = "folder-head";
        const title = document.createElement("div");
        title.className = "folder-name";
        title.textContent = groupTitle(groupId);
        head.append(title);
        if (custom) head.append(renameGroupButton(groupId), deleteGroupButton(groupId));
        folder.append(head);
    }
    const hint = document.createElement("div");
    hint.className = "drop-hint";
    hint.textContent = groupId === "top" ? "放回顶部" : "放到这里";
    folder.append(hint);
    const entries = entriesIn(groupId);
    if (!entries.length && groupId === "mine") {
        const empty = document.createElement("div");
        empty.className = "welcome-note";
        empty.textContent = "还没有";
        folder.append(empty);
    } else if (!entries.length && custom) {
        const empty = document.createElement("div");
        empty.className = "welcome-note";
        empty.textContent = "把文件拖到这里";
        folder.append(empty);
    }
    for (const entry of entries) folder.append(entry.builtin ? builtinRow(entry) : userFileRow(files.files.find((file) => file.id === entry.id)));
    return folder;
}

function builtinRow(entry) {
    const row = document.createElement("div");
    row.className = "file-row";
    row.append(fileButton(entry.id, entry.name, entry.id === "live"));
    return row;
}

function renameGroupButton(groupId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "file-mini";
    button.textContent = "改名";
    button.addEventListener("click", (event) => {
        event.stopPropagation();
        const input = document.createElement("input");
        input.className = "file-rename";
        input.value = groupTitle(groupId);
        const head = button.parentElement;
        head.replaceChildren(input);
        input.focus();
        input.select();
        const commit = () => {
            if (input.dataset.done === "1") return;
            input.dataset.done = "1";
            const result = renameGroup(files, groupId, input.value);
            if (!result.ok) state.message = result.reason;
            else saveFileStore(files, localStorage);
            renderFileTree();
            markDirty();
        };
        input.addEventListener("keydown", (key) => {
            if (key.key === "Enter") commit();
            if (key.key === "Escape") {
                input.dataset.done = "1";
                renderFileTree();
            }
        });
        input.addEventListener("blur", commit);
    });
    return button;
}

function deleteGroupButton(groupId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "file-mini";
    button.textContent = "删除";
    button.addEventListener("click", (event) => {
        event.stopPropagation();
        if (button.dataset.armed !== "1") {
            button.dataset.armed = "1";
            button.textContent = "确定";
            return;
        }
        deleteGroup(files, groupId);
        saveFileStore(files, localStorage);
        state.message = "栏目已删除，文件回到了原来的位置。";
        renderFileTree();
        markDirty();
    });
    return button;
}

function beginNewGroup(actions) {
    if (fileTree.querySelector(".group-draft")) return;
    const input = document.createElement("input");
    input.className = "file-rename group-draft";
    input.placeholder = "例如动态规划";
    actions.after(input);
    input.focus();
    const commit = () => {
        if (input.dataset.done === "1") return;
        input.dataset.done = "1";
        if (!input.value.trim()) {
            input.remove();
            return;
        }
        const result = createGroup(files, input.value);
        if (!result.ok) state.message = result.reason;
        else saveFileStore(files, localStorage);
        renderFileTree();
        markDirty();
    };
    input.addEventListener("keydown", (key) => {
        if (key.key === "Enter") commit();
        if (key.key === "Escape") {
            input.dataset.done = "1";
            input.remove();
        }
    });
    input.addEventListener("blur", commit);
}

function userFileRow(file) {
    const row = document.createElement("div");
    row.className = "file-row";
    row.append(fileButton(file.id, file.name, false));
    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "file-mini";
    rename.textContent = "改名";
    rename.addEventListener("click", (event) => {
        event.stopPropagation();
        const input = document.createElement("input");
        input.className = "file-rename";
        input.value = file.name;
        row.replaceChildren(input);
        input.focus();
        input.select();
        const commit = () => {
            if (input.dataset.done === "1") return;
            input.dataset.done = "1";
            const result = renameUserFile(files, file.id, input.value);
            if (!result.ok) {
                state.message = result.reason;
                markDirty();
            } else {
                saveFileStore(files, localStorage);
            }
            renderFileTree();
            renderTabs();
        };
        input.addEventListener("keydown", (key) => {
            if (key.key === "Enter") commit();
            if (key.key === "Escape") renderFileTree();
        });
        input.addEventListener("blur", commit);
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "file-mini";
    remove.textContent = "删除";
    remove.addEventListener("click", (event) => {
        event.stopPropagation();
        if (remove.dataset.armed !== "1") {
            remove.dataset.armed = "1";
            remove.textContent = "确定";
            return;
        }
        deleteUserFile(files, file.id);
        saveFileStore(files, localStorage);
        renderFileTree();
        renderWelcome();
        if (state.userFileId === file.id) location.hash = "#/";
    });
    row.append(rename, remove);
    return row;
}

function createAndOpenFile() {
    persistEditor();
    const file = createUserFile(files);
    saveFileStore(files, localStorage);
    renderFileTree();
    renderWelcome();
    location.hash = `#/file/${file.id}`;
}

function renderTabs() {
    tabs.replaceChildren();
    const tab = document.createElement("div");
    tab.className = "tab";
    const fileName = currentFileName();
    tab.textContent = fileName;
    tabs.append(tab);
    statusFile.textContent = state.algo ? fileName : "就绪";
    const activeId = state.userFileId || state.algo?.id || "";
    for (const button of fileTree.querySelectorAll(".file")) {
        button.classList.toggle("is-active", button.dataset.file === activeId);
    }
}

function renderStageChrome() {
    const algo = state.algo;
    document.querySelector("#algo-kicker").textContent = algo.id === "live"
        ? `自己写 · ${algo.english}`
        : `预制演示 · ${algo.english}`;
    document.querySelector("#algo-title").textContent = algo.name;
    document.querySelector("#algo-subtitle").textContent = [algo.blurb, COMPLEXITY[algo.id]].filter(Boolean).join(" ");
    renderTools();
    renderOptions();
    renderLegend();
    renderCode(-1);
}

function renderLegend() {
    legendNode.replaceChildren();
    const items = state.algo.id === "live"
        ? liveLegend({
            graph: state.liveKind === "graph",
            structures: currentStructures(),
            drawName: state.drawName,
            table: state.liveKind === "table" ? currentTable() : null,
        })
        : state.algo.legend;
    for (const item of items) {
        const label = document.createElement("span");
        const swatch = document.createElement("i");
        swatch.className = item.line ? "swatch is-line" : "swatch";
        swatch.style.background = item.swatch;
        if (item.border) swatch.style.borderColor = item.border;
        label.append(swatch, document.createTextNode(item.label));
        legendNode.append(label);
    }
}

function toolButton(id, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.classList.toggle("is-on", state.tool === id);
    button.addEventListener("click", () => {
        state.tool = id;
        state.pendingId = null;
        state.message = "";
        renderTools();
    });
    return button;
}

function actionButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

function renderTools() {
    tools.replaceChildren();
    if (state.algo.id === "live") {
        tools.append(
            actionButton("冒泡示例", () => loadLiveExample(BUBBLE_SOURCE)),
            actionButton("队列广度优先", () => loadLiveExample(QUEUE_BFS_SOURCE)),
            actionButton("栈深度优先", () => loadLiveExample(STACK_DFS_SOURCE)),
        );
        if (state.liveKind === "graph") {
            tools.append(
                toolButton("add", "添加"),
                toolButton("connect", "连线"),
                toolButton("delete", "删除"),
                toolButton("move", "移动"),
                toolButton("start", "起点"),
            );
        }
        return;
    }
    if (state.algo.kind === "graph") {
        tools.append(
            toolButton("add", "添加"),
            toolButton("connect", "连线"),
            toolButton("delete", "删除"),
            toolButton("move", "移动"),
        );
        if (state.algo.startable) tools.append(toolButton("start", "起点"));
        tools.append(
            actionButton("示例图", () => {
                if (editingLocked()) {
                    lockNotice("重置后会换上示例图。", () => {
                        state.graph = graphFromSample(state.algo.sample, {
                            directed: state.graph.directed,
                            weighted: state.algo.weighted,
                        });
                        state.pendingId = null;
                        state.message = "已换上示例图。";
                        invalidate();
                    });
                    return;
                }
                state.graph = graphFromSample(state.algo.sample, {
                    directed: state.graph.directed,
                    weighted: state.algo.weighted,
                });
                state.pendingId = null;
                state.message = "已换上示例图。";
                invalidate();
            }),
            actionButton("清空", () => {
                if (editingLocked()) {
                    lockNotice("重置后会清空画布。", () => {
                        state.graph = emptyGraph({
                            directed: state.graph.directed,
                            weighted: state.algo.weighted,
                        });
                        state.pendingId = null;
                        state.message = "画布已清空。";
                        invalidate();
                    });
                    return;
                }
                state.graph = emptyGraph({
                    directed: state.graph.directed,
                    weighted: state.algo.weighted,
                });
                state.pendingId = null;
                state.message = "画布已清空。";
                invalidate();
            }),
        );
        return;
    }

    tools.append(actionButton("随机数据", () => reshuffle()));
    if (state.algo.family === "binary") {
        tools.append(actionButton("目标不在数组里", () => {
            if (editingLocked()) {
                const missing = state.array.values.includes(1) ? 2 : 1;
                lockNotice("重置后会换一个不在数组里的目标。", () => {
                    state.array.target = missing;
                    state.message = `目标改成了 ${missing}，数组里没有它。`;
                    invalidate();
                    renderOptions();
                });
                return;
            }
            const missing = state.array.values.includes(1) ? 2 : 1;
            state.array.target = missing;
            state.message = `目标改成了 ${missing}，数组里没有它。`;
            invalidate();
            renderOptions();
        }));
    }
}

function reshuffle() {
    if (editingLocked()) {
        lockNotice("重置后会换一组数据。", () => reshuffle());
        return;
    }
    const next = makeArray(state.algo, {
        count: state.array.count,
        windowSize: state.array.windowSize,
    });
    state.array.values = next.values;
    state.array.target = next.target;
    state.message = "已生成新数据。";
    invalidate();
    renderOptions();
}

function renderOptions() {
    options.replaceChildren();
    const algo = state.algo;
    if (algo.id === "live") return;
    if (algo.directedToggle) {
        const label = document.createElement("label");
        label.className = "choice";
        const select = document.createElement("select");
        select.innerHTML = "<option value='0'>无向图</option><option value='1'>有向图</option>";
        select.value = state.graph.directed ? "1" : "0";
        select.addEventListener("change", () => {
            if (editingLocked()) {
                const wanted = select.value === "1";
                select.value = state.graph.directed ? "1" : "0";
                lockNotice("重置后可以改边的方向。", () => {
                    state.graph.directed = wanted;
                    state.message = wanted ? "现在是有向图，先点的节点指向后点的节点。" : "现在是无向图。";
                    invalidate();
                });
                return;
            }
            state.graph.directed = select.value === "1";
            state.message = state.graph.directed ? "现在是有向图，先点的节点指向后点的节点。" : "现在是无向图。";
            invalidate();
        });
        label.append(document.createTextNode("边"), select);
        options.append(label);
    }

    if (algo.family === "sort") {
        const label = document.createElement("label");
        label.className = "choice";
        const select = document.createElement("select");
        for (const item of CATALOG.filter((entry) => entry.family === "sort")) {
            const option = document.createElement("option");
            option.value = item.id;
            option.textContent = item.name;
            select.append(option);
        }
        select.value = algo.id;
        select.addEventListener("change", () => {
            state.keep = {
                values: state.array.values.slice(),
                count: state.array.count,
            };
            location.hash = `#/${select.value}`;
        });
        label.append(document.createTextNode("排序"), select);
        options.append(label);
    }

    if (algo.kind === "array") {
        const label = document.createElement("label");
        label.className = "choice";
        const select = document.createElement("select");
        for (let count = 6; count <= 16; count += 1) {
            const option = document.createElement("option");
            option.value = String(count);
            option.textContent = `${count} 项`;
            select.append(option);
        }
        select.value = String(state.array.count);
        select.addEventListener("change", () => {
            if (editingLocked()) {
                const wanted = Number(select.value);
                select.value = String(state.array.count);
                lockNotice("重置后可以改数据长度。", () => {
                    state.array.count = wanted;
                    reshuffle();
                });
                return;
            }
            state.array.count = Number(select.value);
            reshuffle();
        });
        label.append(document.createTextNode("数量"), select);
        options.append(label);
        if (algo.family === "sort" || algo.family === "binary" || algo.family === "window") {
            const custom = document.createElement("label");
            custom.className = "choice";
            const field = document.createElement("input");
            field.type = "text";
            field.value = state.array.values.join(", ");
            field.placeholder = "用逗号输入，回车替换";
            field.setAttribute("aria-label", "自定义数组，回车后替换柱子");
            field.style.width = "140px";
            field.addEventListener("change", () => {
                const values = parseIntList(field.value);
                if (!values) {
                    state.message = "请输入逗号分开的整数，最多 24 个。";
                    markDirty();
                    return;
                }
                const apply = () => {
                    state.array.values = algo.family === "binary" ? [...values].sort((left, right) => left - right) : values.slice();
                    state.array.count = state.array.values.length;
                    if (!state.array.values.includes(state.array.target)) state.array.target = state.array.values[0];
                    state.message = `已换上你输入的 ${state.array.values.length} 个数。`;
                    invalidate();
                    renderOptions();
                };
                if (editingLocked()) {
                    lockNotice("重置后会换上你输入的数组。", apply);
                    return;
                }
                apply();
            });
            custom.append(document.createTextNode("数据"), field);
            options.append(custom);
        }
    }

    if (algo.family === "window") {
        const label = document.createElement("label");
        label.className = "choice";
        const select = document.createElement("select");
        for (const size of [3, 4, 5]) {
            const option = document.createElement("option");
            option.value = String(size);
            option.textContent = `k = ${size}`;
            select.append(option);
        }
        select.value = String(state.array.windowSize);
        select.addEventListener("change", () => {
            if (editingLocked()) {
                const wanted = Number(select.value);
                select.value = String(state.array.windowSize);
                lockNotice("重置后可以改窗口长度。", () => {
                    state.array.windowSize = wanted;
                    state.message = `窗口长度改为 ${state.array.windowSize}。`;
                    invalidate();
                });
                return;
            }
            state.array.windowSize = Number(select.value);
            state.message = `窗口长度改为 ${state.array.windowSize}。`;
            invalidate();
        });
        label.append(document.createTextNode("窗口"), select);
        options.append(label);
    }

    if (algo.family === "binary") {
        const label = document.createElement("label");
        label.className = "choice";
        const input = document.createElement("input");
        input.type = "number";
        input.value = String(state.array.target);
        input.style.width = "72px";
        input.addEventListener("change", () => {
            if (editingLocked()) {
                const wanted = Number(input.value);
                input.value = String(state.array.target);
                lockNotice("重置后可以换目标。", () => {
                    state.array.target = wanted;
                    state.message = `目标是 ${state.array.target}。`;
                    invalidate();
                });
                return;
            }
            state.array.target = Number(input.value);
            state.message = `目标是 ${state.array.target}。`;
            invalidate();
        });
        label.append(document.createTextNode("目标"), input);
        options.append(label);
    }
}

function applyCodeFolds() {
    const hidden = hiddenLines(state.codeRanges, state.codeCollapsed);
    [...codeList.children].forEach((item, index) => {
        const line = index + 1;
        item.hidden = hidden.has(line);
        const toggle = item.querySelector(".fold-toggle");
        const ellipsis = item.querySelector(".fold-ellipsis");
        if (!toggle) return;
        const collapsed = state.codeCollapsed.has(line);
        toggle.textContent = collapsed ? "▸" : "▾";
        toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        toggle.setAttribute("aria-label", collapsed ? "展开这段代码" : "折叠这段代码");
        if (ellipsis) ellipsis.hidden = !collapsed;
    });
}

function buildCodeList(lines) {
    state.codeRanges = foldRanges(lines.join("\n"));
    const starts = new Set(state.codeRanges.map((range) => range.start));
    codeList.replaceChildren();
    lines.forEach((text, index) => {
        const item = document.createElement("li");
        const gutter = document.createElement("span");
        gutter.className = "code-gutter";
        gutter.textContent = String(index + 1);
        const start = index + 1;
        if (starts.has(start)) {
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "fold-toggle";
            toggle.dataset.fold = String(start);
            item.append(gutter, toggle);
            const body = document.createElement("span");
            body.className = "code-text";
            body.textContent = text;
            const ellipsis = document.createElement("button");
            ellipsis.type = "button";
            ellipsis.className = "fold-ellipsis";
            ellipsis.dataset.fold = String(start);
            ellipsis.textContent = "…";
            ellipsis.hidden = true;
            ellipsis.setAttribute("aria-label", "展开这段代码");
            item.append(body, ellipsis);
        } else {
            const pad = document.createElement("span");
            pad.className = "fold-pad";
            pad.setAttribute("aria-hidden", "true");
            const body = document.createElement("span");
            body.className = "code-text";
            body.textContent = text;
            item.append(gutter, pad, body);
        }
        codeList.append(item);
    });
    applyCodeFolds();
}

function renderCode(line) {
    if (state.algo?.id === "live") {
        positionEditorHighlight(line);
        return;
    }
    const presented = presentCode(state.algo.id);
    const lines = presented?.lines || state.algo.code;
    const offset = presented?.offset || 0;
    const shown = line >= 0 ? line + offset : -1;
    if (state.codeAlgo !== state.algo.id) {
        state.codeCollapsed = new Set(state.codeFolds.get(state.algo.id) || []);
        buildCodeList(lines);
        state.codeAlgo = state.algo.id;
    }
    if (shown >= 0) {
        const opened = expandAround(state.codeRanges, state.codeCollapsed, shown + 1);
        if (opened.size !== state.codeCollapsed.size) {
            state.codeCollapsed = opened;
            state.codeFolds.set(state.algo.id, opened);
            applyCodeFolds();
        }
    }
    [...codeList.children].forEach((item, index) => {
        item.classList.toggle("is-current", index === shown);
    });
    if (shown >= 0 && !codeList.children[shown]?.hidden) {
        codeList.children[shown]?.scrollIntoView({ block: "nearest" });
    }
}

function addStat(name, value) {
    const term = document.createElement("dt");
    term.textContent = name;
    const detail = document.createElement("dd");
    detail.textContent = value;
    statsNode.append(term, detail);
}

function renderStats() {
    statsNode.replaceChildren();
    const visual = state.visual;
    if (!visual) return;
    if (showingGraph()) {
        const start = state.graph.startId ?? (state.graph.nodes.length ? Math.min(...state.graph.nodes.map((node) => node.id)) : "—");
        addStat("节点", String(state.graph.nodes.length));
        addStat("边", String(state.graph.edges.length));
        if (state.algo.startable) addStat("起点", String(start));
        addStat("已访问", visual.visitOrder.length ? visual.visitOrder.join(" → ") : "还没有");
        if (state.algo.weighted && (state.algo.id === "prim" || state.algo.id === "kruskal")) {
            let sum = 0;
            for (const edge of state.graph.edges) {
                if (visual.accepted.has(edgeId(edge.from, edge.to, false))) sum += edge.weight;
            }
            addStat("已选权值", String(sum));
        }
        if (state.algo.id === "dijkstra") {
            const known = [...visual.distance.values()].filter((value) => value < Number.MAX_SAFE_INTEGER / 2).length;
            addStat("已写入距离", String(known));
        }
        return;
    }

    addStat("规模", String(state.array?.values.length || 0));
    addStat("比较", String(visual.compares ?? 0));
    if (state.algo.id === "live" || state.algo.family === "sort") addStat("交换", String(visual.swaps ?? 0));
    if (state.algo.family === "insertion" || state.algo.id === "live") addStat("写入", String(visual.assigns ?? 0));
    if (state.algo.family === "binary") {
        addStat("目标", String(state.array.target));
        addStat("区间", visual.range ? `[${visual.range.left}, ${visual.range.right}]` : "整个数组");
    }
    if (state.algo.family === "window") {
        addStat("当前和", visual.windowSum == null ? "—" : String(visual.windowSum));
        addStat("最佳和", visual.bestSum == null ? "—" : String(visual.bestSum));
    }
}

function renderTransport() {
    const hasData = state.algo.id === "live"
        ? Boolean(!state.liveError && state.ops.length)
        : true;
    const finished = state.prepared && state.cursor >= state.ops.length && state.ops.length > 0;
    const enabled = {
        backstep: state.prepared && state.cursor > 0 && !state.playing,
        play: hasData,
        step: hasData && !state.playing && (!state.prepared || state.cursor < state.ops.length),
        reset: state.prepared && state.ops.length > 0,
        over: hasData && !state.playing && state.algo.id === "live" && state.prepared,
        out: hasData && !state.playing && state.algo.id === "live" && state.prepared,
    };
    for (const button of transportButtons) {
        if (button.dataset.action in enabled) button.disabled = !enabled[button.dataset.action];
    }
    const playingNow = state.playing;
    playButton.classList.toggle("is-playing", playingNow);
    playButton.querySelector(".icon-play").classList.toggle("is-off", playingNow);
    playButton.querySelector(".icon-pause").classList.toggle("is-off", !playingNow);
    playButton.title = playingNow ? "暂停" : "播放";
    playButton.setAttribute("aria-label", playingNow ? "暂停" : "播放");
    const current = state.cursor;
    const total = state.prepared ? state.ops.length : 0;
    const stepText = `第 ${current} / ${total} 步`;
    progressNode.textContent = stepText;
    stepLabel.textContent = stepText;
    if (document.activeElement !== stepRange) {
        stepRange.max = String(Math.max(total, 1));
        stepRange.value = String(Math.min(current, total));
        stepRange.disabled = total === 0;
    }
    let statusText = "";
    if (state.message?.startsWith("动画停在")) statusText = state.message;
    else if (state.liveError && state.algo.id === "live") statusText = formatLiveError(state.liveError);
    else if (!state.prepared || state.cursor === 0) {
        statusText = state.message || (showingGraph() && state.graph && !state.graph.nodes.length
            ? "图是空的。点播放会说明原因，也可以先加节点。"
            : "可以改数据，然后播放或单步。");
    } else if (state.playing) statusText = `正在播放 ${current} / ${total}`;
    else if (state.message?.includes("断点") || state.message?.startsWith("条件成立")) statusText = state.message;
    else if (finished) {
        const last = state.ops[state.ops.length - 1];
        if (state.visual?.cycle) statusText = "图里有环，排序停住了。";
        else if (last?.role === "empty" || last?.role === "partial" || last?.role === "forest") {
            statusText = describeOp(state.algo.id, last);
        } else statusText = `播放完成，共 ${total} 步。`;
    } else statusText = `暂停在第 ${current} 步，共 ${total} 步。`;
    paintStatus(statusText);
    const badge = document.querySelector("#preview-badge");
    if (badge) {
        if (state.playing) {
            badge.hidden = false;
            badge.textContent = "播放中";
        } else if (state.prepared && state.cursor === 0 && total > 0 && !state.liveError) {
            badge.hidden = false;
            badge.textContent = "预览 · 第 0 步";
        } else badge.hidden = true;
    }
    const errorCount = document.querySelector("#status-errors");
    if (errorCount) errorCount.textContent = state.liveError ? "1 处错误" : "";
    const step = state.cursor > 0 ? state.ops[state.cursor - 1] : null;
    const spoken = step ? `第 ${current} 步，${describeOp(state.algo.id, step)}` : "";
    const liveRegion = document.querySelector("#step-live");
    if (liveRegion && liveRegion.textContent !== spoken) liveRegion.textContent = spoken;
    paintWatch(step?.vars || state.liveVars);
    const logList = document.querySelector("#log-list");
    if (logList && logList.childElementCount !== state.logs.length) {
        logList.replaceChildren(...state.logs.map((text) => {
            const item = document.createElement("li");
            item.textContent = text;
            return item;
        }));
    }
    captionNode.textContent = state.message && state.cursor === 0 ? state.algo.hint : (step ? describeOp(state.algo.id, step) : state.algo.hint);
    renderCode(step && step.codeLine >= 0 ? step.codeLine : -1);
    renderStats();
    if (state.algo?.id === "live") {
        renderVars();
        renderLegend();
    }
    if (!document.querySelector("#step-table")?.hidden) renderStepTable();
}

function paintStatus(text) {
    statusNode.replaceChildren(document.createTextNode(text || ""));
    if (!String(text || "").startsWith("动画停在")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inline-reset";
    button.textContent = state.pendingEdit ? "重置并应用" : "重置";
    button.addEventListener("click", () => {
        const apply = state.pendingEdit;
        state.pendingEdit = null;
        reset();
        apply?.();
    });
    statusNode.append(button);
}

function setIntroMode(on) {
    const intro = document.querySelector("#intro");
    const ide = document.querySelector(".ide");
    if (intro) intro.hidden = !on;
    if (ide) ide.hidden = on;
    if (on) startIntroDemo();
    else stopIntroDemo();
}

let introTimer = 0;

function stopIntroDemo() {
    clearTimeout(introTimer);
    cancelAnimationFrame(introTimer);
    introTimer = 0;
}

function startIntroDemo() {
    try {
        startIntroDemoNow();
    } catch (error) {
        console.error(error);
    }
}

function startIntroDemoNow() {
    stopIntroDemo();
    const canvas = document.querySelector("#intro-board");
    const lines = [...document.querySelectorAll("#intro-code li")];
    if (!canvas) return;
    const values = [5, 1, 4, 2, 8, 3];
    const ops = runBubble(values);
    const visual = createArrayVisual(values);
    let cursor = 0;
    let nextStep = 0;
    const paint = (now) => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, rect.width);
        const height = Math.max(1, rect.height);
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawArray(ctx, width, height, visual, now);
    };
    const advance = (now) => {
        if (cursor < ops.length) {
            const step = ops[cursor];
            applyArrayStep(visual, step);
            if (visual.swap) {
                if (reducedMotion) settleArraySwap(visual);
                else {
                    visual.swap.startedAt = now;
                    visual.swap.wall = 280;
                }
            }
            lines.forEach((item, index) => item.classList.toggle("is-current", index === step.codeLine));
            cursor += 1;
        } else {
            cursor = 0;
            visual.display = values.slice();
            visual.shown = values.slice();
            visual.swap = null;
            visual.highlights = [];
            visual.sorted = new Set();
            visual.mode = "none";
            lines.forEach((item) => item.classList.remove("is-current"));
        }
        nextStep = now + (reducedMotion ? 700 : visual.swap ? 320 : 520);
    };
    const frame = (now) => {
        if (document.querySelector("#intro")?.hidden) return;
        const swapDone = !visual.swap?.startedAt || now - visual.swap.startedAt >= (visual.swap.wall || 1);
        if (now >= nextStep && visualsSettled(visual) && swapDone) advance(now);
        paint(now);
        introTimer = reducedMotion ? setTimeout(() => frame(performance.now()), 700) : requestAnimationFrame(frame);
    };
    introTimer = requestAnimationFrame(frame);
}

function route() {
    const parsed = parseRoute(location.hash);
    try {
        state.shareCode = parsed.code ? decodeSource(parsed.code) : "";
        state.shareBreakpoints = parsed.breakpoints || [];
    } catch {
        state.shareCode = "";
        state.shareBreakpoints = [];
    }
    const id = parsed.path;
    if (!id) {
        setIntroMode(true);
        welcome.hidden = false;
        stage.hidden = true;
        state.playing = false;
        if (state.algo?.id === "live") persistEditor();
        state.algo = null;
        state.userFileId = null;
        document.title = "算法可视化";
        return;
    }
    setIntroMode(false);
    sidebar.classList.remove("is-open");
    if (id.startsWith("file/")) {
        const file = files.files.find((item) => item.id === id.slice(5));
        welcome.hidden = Boolean(file);
        stage.hidden = !file;
        if (!file) {
            state.playing = false;
            state.algo = null;
            state.userFileId = null;
            document.title = "算法可视化";
            renderTabs();
            return;
        }
        if (state.userFileId !== file.id || state.algo?.id !== "live") {
            persistEditor();
            state.userFileId = file.id;
            openAlgo(LIVE_ALGO);
        }
        renderTabs();
        ensureFrame();
        return;
    }
    const algo = findAlgo(id);
    welcome.hidden = Boolean(algo);
    stage.hidden = !algo;
    if (!algo) {
        persistEditor();
        state.playing = false;
        state.algo = null;
        state.userFileId = null;
        document.title = "算法可视化";
        renderTabs();
        return;
    }
    if (algo.id === "live" && state.userFileId) {
        persistEditor();
        state.userFileId = null;
        openAlgo(algo);
        renderTabs();
        ensureFrame();
        return;
    }
    const keep = state.keep;
    state.keep = null;
    if (algo.id === "live" && state.shareCode) {
        openAlgo(algo);
    } else if (!state.algo || state.algo.id !== algo.id || keep) {
        if (state.algo?.id === "live") persistEditor();
        state.userFileId = null;
        openAlgo(algo, keep);
    }
    renderTabs();
    ensureFrame();
}

function boardPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function currentHit(point) {
    const metrics = metricsNow();
    if (!graphPage()) return { node: null, edge: null, metrics };
    return {
        node: hitNode(state.graph.nodes, point.x, point.y, metrics),
        edge: hitEdge(state.graph.nodes, state.graph.edges, point.x, point.y, metrics),
        metrics,
    };
}

function guardEdit() {
    if (!editingLocked()) return true;
    lockNotice("重置后可以继续改图。", null);
    return false;
}

function connectFrom(id) {
    if (!guardEdit()) return;
    if (state.pendingId == null) {
        state.pendingId = id;
        state.message = `已选中节点 ${id}，再点另一个节点连线。`;
        markDirty();
        return;
    }
    if (state.pendingId === id) {
        state.pendingId = null;
        state.message = "已取消连线。";
        markDirty();
        return;
    }
    const result = addEdge(state.graph, state.pendingId, id, metricsNow());
    state.pendingId = null;
    state.message = result.ok ? "已连上一条边。" : result.reason;
    if (result.ok) changedGraph(state.message);
    else markDirty();
}

function onPointerDown(event) {
    if (!graphPage()) return;
    const point = boardPoint(event);
    state.pointerPos = point;
    if (event.button === 2 || event.ctrlKey) {
        event.preventDefault();
        const hit = currentHit(point);
        if (hit.node) connectFrom(hit.node.id);
        return;
    }
    if (event.button !== 0) return;
    const hit = currentHit(point);
    state.pointer = {
        id: event.pointerId,
        x: point.x,
        y: point.y,
        node: hit.node,
        edge: hit.node ? null : hit.edge,
        moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
    if (stage.hidden) return;
    const point = boardPoint(event);
    state.pointerPos = point;
    if (graphPage()) {
        const hit = currentHit(point);
        state.hoverId = hit.node?.id ?? null;
    }
    if (!state.pointer || event.pointerId !== state.pointer.id || event.buttons === 0) return;
    const distance = Math.hypot(point.x - state.pointer.x, point.y - state.pointer.y);
    if (distance > 6) state.pointer.moved = true;
    if (!state.pointer.node || !state.pointer.moved) return;
    if (state.tool !== "add" && state.tool !== "move") return;
    if (!guardEdit()) return;
    const metrics = metricsNow();
    const next = toNorm(point.x, point.y, metrics);
    if (!moveNode(state.graph, state.pointer.node.id, next.x, next.y, metrics)) return;
    if (state.algo.id === "live") {
        saveLivePositions();
        markDirty();
    } else invalidate();
}

function onPointerUp(event) {
    const drag = state.pointer;
    if (!drag || event.pointerId !== drag.id) return;
    state.pointer = null;
    if (drag.moved || !graphPage()) return;
    const point = boardPoint(event);
    if (state.tool === "delete") {
        if (!guardEdit()) return;
        if (drag.node) {
            removeNode(state.graph, drag.node.id);
            if (state.pendingId === drag.node.id) state.pendingId = null;
            changedGraph(`已删除节点 ${drag.node.id}。`);
        } else if (drag.edge) {
            removeEdge(state.graph, drag.edge.from, drag.edge.to);
            changedGraph("已删除这条边。");
        }
        return;
    }
    if (state.tool === "connect" && drag.node) {
        connectFrom(drag.node.id);
        return;
    }
    if (state.tool === "start" && drag.node) {
        if (!guardEdit()) return;
        state.graph.startId = drag.node.id;
        changedGraph(`起点改成节点 ${drag.node.id}。`);
        return;
    }
    if (state.tool !== "add" && state.tool !== "move") return;
    const now = performance.now();
    if (drag.node) {
        if (state.lastTap && state.lastTap.kind === "node" && state.lastTap.id === drag.node.id && now - state.lastTap.time < 320) {
            if (!guardEdit()) return;
            const result = removeNode(state.graph, drag.node.id, { isolatedOnly: true });
            if (result.ok) changedGraph(`已删除节点 ${drag.node.id}。`);
            else {
                state.message = result.reason;
                markDirty();
            }
            state.lastTap = null;
            return;
        }
        state.lastTap = { kind: "node", id: drag.node.id, time: now };
        return;
    }
    if (drag.edge) {
        const key = `${drag.edge.from}-${drag.edge.to}`;
        if (state.lastTap && state.lastTap.kind === "edge" && state.lastTap.id === key && now - state.lastTap.time < 320) {
            if (!guardEdit()) return;
            removeEdge(state.graph, drag.edge.from, drag.edge.to);
            changedGraph("已删除这条边。");
            state.lastTap = null;
            return;
        }
        state.lastTap = { kind: "edge", id: key, time: now, x: point.x, y: point.y };
        return;
    }
    if (!guardEdit()) return;
    const metrics = metricsNow();
    const spot = toNorm(point.x, point.y, metrics);
    const node = addNode(state.graph, spot.x, spot.y, metrics);
    if (node) changedGraph(`已添加节点 ${node.id}。`);
    else {
        state.message = "这里离别的节点太近了。";
        markDirty();
    }
}

let frameHandle = 0;

function markDirty() {
    state.chromeDirty = true;
    ensureFrame();
}

function ensureFrame() {
    if (frameHandle) return;
    frameHandle = requestAnimationFrame(frame);
}

function paintBoard(ctx, width, height, now) {
    const mode = canvasMode({
        algoId: state.algo.id,
        algoKind: state.algo.kind,
        liveKind: state.liveKind,
    });
    const structures = currentStructures();
    const table = mode === "table" ? currentTable() : null;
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
        drawArray(ctx, width, mainHeight, state.visual, now);
    } else if (!structures.length) {
        drawArray(ctx, width, height, state.visual, now);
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

function frame(now) {
    frameHandle = 0;
    if (stage.hidden || !state.algo) return;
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
            applyOne(step, true);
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
    const looping = state.playing || swapBusy(now) || !visualsSettled(state.visual) || (!reducedMotion && (hot || mode === "graph"));
    if (looping) frameHandle = requestAnimationFrame(frame);
    if (!state.chromeDirty && !swapBusy(now) && mode !== "graph") return;
    const view = prepareCanvas(canvas);
    paintBoard(view.ctx, view.width, view.height, now);
    if (state.chromeDirty) {
        renderTransport();
        state.chromeDirty = false;
    }
}

for (const button of transportButtons) {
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

function seekTo(cursor) {
    if (state.playing) pause();
    if (!state.prepared && !prepare()) return;
    const target = Math.max(0, Math.min(state.ops.length, cursor));
    replayTo(target);
}

stepRange.addEventListener("input", () => {
    seekTo(Number(stepRange.value));
});

speedInput.addEventListener("input", () => {
    state.speed = Number(speedInput.value);
    speedLabel.textContent = `${Number(state.speed.toFixed(2))}×`;
});

canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);
canvas.addEventListener("click", () => {
    if (state.algo?.kind === "array" && state.algo.id !== "live") reshuffle();
});

window.addEventListener("keydown", (event) => {
    if (stage.hidden) return;
    if (event.target.closest("input, select, textarea")) return;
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
    } else if (event.key === "r" || event.key === "R") {
        reset();
    }
});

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
    rememberCursor();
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
    loadCondition();
}

function formatLiveError(error) {
    if (!error) return "";
    if (error.line > 0 && !String(error.message).startsWith("第")) {
        return `第 ${error.line} 行：${error.message}`;
    }
    return error.message;
}

function setEditorMode(on) {
    editorWrap.hidden = !on;
    codeList.hidden = on;
    editorActions.hidden = !on;
    varPanel.hidden = !on;
    if (varSplit) varSplit.hidden = !on;
    codeHeading.textContent = "代码";
    workspace.classList.toggle("is-live", on);
    stage.classList.toggle("is-live", on);
    scheduleSplit();
}

function isNarrow() {
    return window.matchMedia("(max-width: 860px)").matches;
}

function applySplit() {
    const narrow = isNarrow();
    workspace.classList.toggle("is-stacked", narrow);
    const codeFirst = workspace.classList.contains("is-live");
    codePanel.style.order = codeFirst ? "0" : "2";
    splitter.style.order = "1";
    canvasPanel.style.order = codeFirst ? "2" : "0";
    const rect = workspace.getBoundingClientRect();
    const style = getComputedStyle(workspace);
    const padStart = narrow ? parseFloat(style.paddingTop) : parseFloat(style.paddingLeft);
    const padEnd = narrow ? parseFloat(style.paddingBottom) : parseFloat(style.paddingRight);
    const inner = (narrow ? rect.height : rect.width) - padStart - padEnd;
    const min = narrow ? 140 : 220;
    const gutter = narrow ? 10 : 6;
    const share = narrow ? split.mobile : split.desktop;
    splitter.title = narrow ? "拖动调整高度，双击恢复" : "拖动调整大小，双击恢复";
    splitter.setAttribute("aria-orientation", narrow ? "horizontal" : "vertical");
    if (inner < min * 2 + gutter) return;
    const available = inner - gutter;
    const used = clampShare(share, available, min);
    const codePx = Math.round(available * used);
    codePanel.style.flex = `0 0 ${codePx}px`;
    canvasPanel.style.flex = `0 0 ${available - codePx}px`;
    splitter.setAttribute("aria-valuenow", String(Math.round(used * 100)));
    applyVarHeight();
}

function applyVarHeight() {
    if (!varPanel || varPanel.hidden || !codePanel) return;
    const total = codePanel.clientHeight;
    if (total < 220) return;
    const height = Math.round(total * clampVars(split.vars));
    const clamped = Math.max(96, Math.min(total - 180, height));
    varPanel.style.flex = `0 0 ${clamped}px`;
    varPanel.style.height = `${clamped}px`;
    varPanel.style.maxHeight = "none";
    state.monaco?.layout();
}

function scheduleSplit() {
    requestAnimationFrame(() => {
        applySplit();
        state.monaco?.layout();
    });
}

function startFileDrag(event, id, name) {
    if (event.button !== 0) return;
    fileDrag = { id, name, x: event.clientX, y: event.clientY, moved: false, pointerId: event.pointerId };
}

function moveFileDrag(event) {
    if (!fileDrag || event.pointerId !== fileDrag.pointerId) return;
    if (!fileDrag.moved && Math.hypot(event.clientX - fileDrag.x, event.clientY - fileDrag.y) < 6) return;
    if (!fileDrag.moved) {
        fileDrag.moved = true;
        document.body.classList.add("is-file-drag");
        dragGhost.hidden = false;
        dragGhost.textContent = fileDrag.name;
    }
    dragGhost.style.left = `${event.clientX + 12}px`;
    dragGhost.style.top = `${event.clientY + 12}px`;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-group]");
    for (const node of fileTree.querySelectorAll("[data-group]")) {
        node.classList.toggle("is-drop", node === target);
    }
}

function endFileDrag(event) {
    if (!fileDrag || event.pointerId !== fileDrag.pointerId) return;
    const drag = fileDrag;
    fileDrag = null;
    dragGhost.hidden = true;
    document.body.classList.remove("is-file-drag");
    const marked = fileTree.querySelector("[data-group].is-drop");
    for (const node of fileTree.querySelectorAll(".is-drop")) node.classList.remove("is-drop");
    if (!drag.moved) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (!marked || marked.dataset.group === groupOf(files, drag.id)) return;
    const result = moveFile(files, drag.id, marked.dataset.group);
    if (!result.ok) state.message = result.reason;
    else saveFileStore(files, localStorage);
    renderFileTree();
    markDirty();
}

function currentStructures() {
    if (state.algo?.id !== "live" || !state.prepared || state.cursor <= 0) return [];
    return state.ops[state.cursor - 1]?.structures || [];
}

function currentTable() {
    if (state.algo?.id !== "live" || state.liveKind !== "table" || !state.prepared) return null;
    if (state.cursor <= 0) return previewTable(state.ops, state.drawName);
    return state.ops[state.cursor - 1]?.table || previewTable(state.ops, state.drawName);
}

function renderVars() {
    if (state.algo?.id !== "live") {
        varPanel.hidden = true;
        return;
    }
    varPanel.hidden = false;
    const snapshot = state.cursor > 0
        ? (state.ops[state.cursor - 1]?.vars || state.liveVars)
        : state.liveVars;
    varList.replaceChildren();
    const stack = state.cursor > 0 ? (state.ops[state.cursor - 1]?.stack || []) : [];
    if (stack.length) {
        const title = document.createElement("div");
        title.className = "var-label";
        title.textContent = "调用栈";
        varList.append(title);
        stack.forEach((name, index) => {
            const row = document.createElement("div");
            row.className = "var-row";
            const mark = document.createElement("span");
            mark.textContent = index === stack.length - 1 ? "当前" : "调用";
            const value = document.createElement("span");
            value.textContent = name;
            row.append(mark, value);
            varList.append(row);
        });
    }
    const groups = [
        ["局部", snapshot?.locals || []],
        ["全局", snapshot?.globals || []],
    ];
    let any = false;
    for (const [label, items] of groups) {
        if (!items.length) continue;
        any = true;
        const title = document.createElement("div");
        title.className = "var-label";
        title.textContent = label;
        varList.append(title);
        for (const item of items) {
            const row = document.createElement("div");
            row.className = "var-row";
            const name = document.createElement("span");
            name.textContent = item.name;
            const value = document.createElement("span");
            value.textContent = item.value;
            row.append(name, value);
            varList.append(row);
        }
    }
    if (!any) {
        const empty = document.createElement("p");
        empty.className = "var-empty";
        empty.textContent = state.cursor === 0 ? "还没执行到变量。" : "这一步没有变量。";
        varList.append(empty);
    }
}

function renderEditorChrome() {
    if (state.liveError) {
        editorError.hidden = false;
        editorError.textContent = formatLiveError(state.liveError);
        state.monaco?.setError(state.liveError.line, state.liveError.column, formatLiveError(state.liveError));
    } else {
        editorError.hidden = true;
        editorError.textContent = "";
        state.monaco?.setError(0);
    }
}

function positionEditorHighlight(line) {
    const next = line >= 0 ? line + 1 : 0;
    if (state.editorLine === next) return;
    state.editorLine = next;
    state.monaco?.highlightLine(next);
}

const compileWaits = new Map();
let compileSerial = 0;
let liveWorker = null;
let liveWorkerFailed = false;

function ensureLiveWorker() {
    if (liveWorker || liveWorkerFailed) return liveWorker;
    try {
        liveWorker = new Worker(new URL("./live-worker.js", import.meta.url), { type: "module" });
        liveWorker.onmessage = (event) => finishCompileMessage(event.data || {});
        liveWorker.onerror = () => {
            liveWorkerFailed = true;
            liveWorker = null;
        };
    } catch {
        liveWorkerFailed = true;
        liveWorker = null;
    }
    return liveWorker;
}

function applyCompileSuccess(result, source, autoplay, previousCursor) {
    state.compiling = false;
    state.liveError = null;
    state.liveKind = result.kind;
    state.message = result.ops.length
        ? `已根据代码生成 ${result.ops.length} 步。点播放再看动画。`
        : "这段代码没有产生可以播放的步骤。试试给 vector<int> 赋值，或写 addEdge 画一条边。";
    state.ops = result.ops;
    state.cursor = 0;
    state.prepared = true;
    state.wait = 0;
    state.playing = Boolean(autoplay && result.ops.length);
    state.breakArmed = BREAK_CLEAR;
    state.liveVars = result.initialVars || { locals: [], globals: [] };
    state.drawName = result.drawName || "";
    if ((result.drawNames || []).length > 1 && result.drawName) {
        state.message = `柱子画的是 vector<int> ${result.drawName}，其余 vector<int> 画在下面。`;
    }
    if (result.kind === "table") {
        state.graph = null;
        state.array = null;
        state.visual = { display: [], note: "" };
    } else if (result.kind === "graph" && result.graph) {
        state.graph = applyLivePositions(result.graph);
        saveLivePositions();
        state.array = null;
        state.visual = createGraphVisual();
    } else {
        state.graph = null;
        state.array = { values: result.values, count: result.values.length, target: 0, windowSize: 4 };
        state.visual = createArrayVisual(result.values);
        if (!result.values.length && result.drawName) state.visual.note = `${result.drawName} 还没有写入`;
    }
    const kept = !autoplay && previousCursor > 0 && previousCursor <= result.ops.length ? previousCursor : 0;
    const remembered = kept > 0 ? kept : storedCursor(source);
    if (remembered > 0 && remembered <= result.ops.length) {
        replayTo(remembered);
        if (kept === 0) state.message = `已回到上次的第 ${remembered} 步。点播放继续。`;
    }
}

function applyCompileError(error, source, options) {
    state.compiling = false;
    state.playing = false;
    state.wait = 0;
    state.liveError = error instanceof LiveCodeError
        ? error
        : new LiveCodeError(error?.message || "这段代码没法运行", error?.line || 1, error?.column || 1);
    state.ops = [];
    state.cursor = 0;
    state.prepared = false;
    state.message = formatLiveError(state.liveError);
    const preview = drawSpecFromSource(source);
    if (preview.values.length) {
        state.liveKind = "array";
        state.graph = null;
        state.drawName = preview.name || "";
        state.array = { values: preview.values, count: preview.values.length, target: 0, windowSize: 4 };
        state.visual = createArrayVisual(preview.values);
    } else if (options.resetOnError || !state.visual?.display?.length) {
        state.array = null;
        state.graph = null;
        state.visual = { display: [], note: "这段代码还不能运行。" };
    }
}

function publishCompile(previousKind) {
    renderEditorChrome();
    renderLegend();
    if (state.liveKind !== previousKind) {
        renderTools();
        renderOptions();
    }
    markDirty();
}

function compileLiveNow(source, autoplay, previousKind, previousCursor, options) {
    try {
        applyCompileSuccess(runLiveCode(source), source, autoplay, previousCursor);
    } catch (error) {
        applyCompileError(error, source, options);
    }
    publishCompile(previousKind);
}

function finishCompileMessage(data) {
    const wait = compileWaits.get(data.id);
    compileWaits.delete(data.id);
    if (!wait || data.id !== compileSerial) return;
    if (wait.generation !== state.liveGeneration || state.algo?.id !== "live") {
        state.compiling = false;
        return;
    }
    if (data.ok) applyCompileSuccess(data.result, wait.source, wait.autoplay, wait.previousCursor);
    else applyCompileError(data, wait.source, wait.options);
    publishCompile(wait.previousKind);
    const latest = state.monaco?.getValue();
    if (state.algo?.id === "live" && latest != null && latest !== wait.source) compileLive(false);
}

function compileLive(autoplay, options = {}) {
    if (state.algo?.id !== "live") return;
    const generation = options.generation ?? state.liveGeneration;
    if (generation !== state.liveGeneration) return;
    const source = state.monaco ? state.monaco.getValue() : BUBBLE_SOURCE;
    state.compiledSource = source;
    const previousKind = state.liveKind;
    const previousCursor = state.prepared ? state.cursor : 0;
    const preview = drawSpecFromSource(source);
    if (!state.prepared && preview.values.length) {
        state.liveKind = "array";
        state.array = { values: preview.values, count: preview.values.length, target: 0, windowSize: 4 };
        state.visual = createArrayVisual(preview.values);
        state.drawName = preview.name || "";
    }
    state.compiling = true;
    state.message = "正在根据代码生成步骤…";
    markDirty();
    const worker = ensureLiveWorker();
    if (!worker) {
        compileLiveNow(source, autoplay, previousKind, previousCursor, options);
        return;
    }
    const id = ++compileSerial;
    compileWaits.set(id, { source, autoplay, previousKind, previousCursor, options, generation });
    worker.postMessage({ id, source, generation });
}

function loadLiveExample(source) {
    state.livePositions = null;
    state.editorLine = -1;
    state.monaco?.setValue(source);
    persistEditor();
    compileLive(false);
    renderTools();
    renderOptions();
    renderLegend();
}

function paintFontControls() {
    const readout = document.querySelector("#font-size");
    const down = document.querySelector("#font-down");
    const up = document.querySelector("#font-up");
    if (readout) readout.textContent = String(state.fontSize);
    if (down) down.disabled = state.fontSize <= FONT_MIN;
    if (up) up.disabled = state.fontSize >= FONT_MAX;
    const size = `${state.fontSize}px`;
    codeList.style.fontSize = size;
    document.querySelector(".code-panel")?.style.setProperty("--code-font-size", size);
    document.documentElement.style.setProperty("--code-font-size", size);
}

function applyFontSize(size, fromEditor = false) {
    const next = clampFontSize(size);
    state.fontSize = next;
    paintFontControls();
    if (!fromEditor || size !== next) state.monaco?.setFontSize(next);
    try { saveFontSize(localStorage, next); } catch { /* 字号这次没写进本地存储。 */ }
}

function showEditorFailure() {
    monacoHost.replaceChildren();
    const note = document.createElement("p");
    note.className = "editor-load-error";
    note.textContent = "编辑器没有加载出来。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "再试一次";
    retry.addEventListener("click", () => {
        note.textContent = "正在重新加载编辑器…";
        retry.disabled = true;
        state.monaco = null;
        ensureMonaco(sourceFor(state.userFileId)).then(() => {
            compileLive(false);
        }).catch(() => showEditorFailure());
    });
    note.append(document.createElement("br"), retry);
    monacoHost.append(note);
}

async function loadMonacoModule() {
    try {
        return await import("../vendor/monaco.js");
    } catch {
        return import(`../vendor/monaco.js?retry=${Date.now()}`);
    }
}

function preloadMonaco() {
    const load = () => {
        loadMonacoModule().catch(() => { /* 打开实时编辑时会再试一次。 */ });
    };
    if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 1200 });
    else setTimeout(load, 300);
}

async function ensureMonaco(initial) {
    if (state.monaco) return state.monaco;
    const module = await loadMonacoModule();
    if (state.monaco) return state.monaco;
    state.monaco = module.createCppEditor(monacoHost, initial, (value) => {
        if (state.algo?.id !== "live") return;
        updateSource(files, state.userFileId || "live", value);
        try { saveFileStore(files, localStorage); } catch { /* 这一次写不进本地存储。 */ }
        clearTimeout(state.liveTimer);
        const generation = state.liveGeneration;
        const previous = state.compiledSource || "";
        const replaced = value !== previous && Math.abs(value.length - previous.length) > 24;
        state.liveTimer = setTimeout(() => {
            if (generation !== state.liveGeneration || state.algo?.id !== "live") return;
            const latest = state.monaco?.getValue() ?? value;
            if (latest === state.compiledSource && state.prepared && !state.compiling) return;
            compileLive(false);
        }, replaced ? 20 : 450);
    }, (lines) => rememberBreakpoints(lines), {
        fontSize: state.fontSize,
        onFontSize: (size) => applyFontSize(size, true),
    });
    state.monaco.setFontSize(state.fontSize);
    paintEditorTheme();
    return state.monaco;
}

function paintEditorTheme() {
    const monaco = globalThis.monaco;
    if (!monaco || paintEditorTheme.done) return;
    paintEditorTheme.done = true;
    monaco.editor.defineTheme("algoviz", {
        base: "vs-dark",
        inherit: true,
        rules: [
            { token: "keyword", foreground: "7AA2FF", fontStyle: "bold" },
            { token: "string", foreground: "FF7A18" },
            { token: "comment", foreground: "C4B15A" },
            { token: "number", foreground: "FFE14A" },
        ],
        colors: {
            "editor.background": "#14120A",
            "editor.foreground": "#F4F4F4",
            "editorLineNumber.foreground": "#5C4E12",
            "editorLineNumber.activeForeground": "#111111",
            "editorGutter.background": "#FFD400",
            "editorGutter.foldingControlForeground": "#111111",
            "editor.lineHighlightBackground": "#00000000",
            "editor.lineHighlightBorder": "#00000000",
            "editor.selectionBackground": "#2F6BFF66",
            "editorCursor.foreground": "#FFD400",
            "editorWidget.background": "#14120A",
        },
    });
    monaco.editor.setTheme("algoviz");
    monaco.editor.getEditors?.()[0]?.updateOptions?.({
        renderLineHighlight: "gutter",
        lineNumbersMinChars: 2,
        lineDecorationsWidth: 10,
    });
}

async function openLive() {
    const generation = state.liveGeneration;
    setEditorMode(true);
    state.message = "正在打开编辑器…";
    markDirty();
    const failTimer = setTimeout(() => {
        if (!state.monaco && monacoHost.textContent.includes("编辑器加载中")) showEditorFailure();
    }, 8000);
    let source = sourceFor(state.userFileId);
    if (state.shareCode) {
        source = state.shareCode;
        updateSource(files, state.userFileId || "live", source);
        try { saveFileStore(files, localStorage); } catch { /* 分享的代码这次没存下。 */ }
    }
    try {
        await ensureMonaco(source);
    } catch (error) {
        clearTimeout(failTimer);
        showEditorFailure();
        console.error(error);
        return;
    }
    clearTimeout(failTimer);
    if (generation !== state.liveGeneration || state.algo?.id !== "live") return;
    state.livePositions = null;
    if (state.monaco.getValue() !== source) {
        state.editorLine = -1;
        state.monaco.setValue(source);
    }
    restoreBreakpoints();
    compileLive(false, { generation, resetOnError: true });
    document.title = `${currentFileName()} · 算法可视化`;
    renderStageChrome();
    markDirty();
    requestAnimationFrame(() => {
        state.monaco?.setCompact(window.matchMedia("(max-width: 860px)").matches);
        state.monaco?.layout();
    });
}

window.addEventListener("resize", () => {
    state.monaco?.setCompact(isNarrow());
    scheduleSplit();
});

splitter.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add("is-active");
    document.body.classList.add("is-splitting");
    const move = (pointer) => {
        const narrow = isNarrow();
        const rect = workspace.getBoundingClientRect();
        const share = shareFromPointer({
            start: narrow ? rect.top : rect.left,
            size: narrow ? rect.height : rect.width,
            client: narrow ? pointer.clientY : pointer.clientX,
            codeFirst: workspace.classList.contains("is-live"),
            min: narrow ? 140 : 220,
        });
        if (narrow) split.mobile = share;
        else split.desktop = share;
        applySplit();
        state.monaco?.layout();
    };
    const stop = () => {
        splitter.classList.remove("is-active");
        document.body.classList.remove("is-splitting");
        splitter.removeEventListener("pointermove", move);
        splitter.removeEventListener("pointerup", stop);
        splitter.removeEventListener("pointercancel", stop);
        saveSplit(localStorage, split);
        state.monaco?.layout();
    };
    splitter.addEventListener("pointermove", move);
    splitter.addEventListener("pointerup", stop);
    splitter.addEventListener("pointercancel", stop);
});

varSplit?.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || varSplit.hidden) return;
    event.preventDefault();
    varSplit.setPointerCapture(event.pointerId);
    varSplit.classList.add("is-active");
    document.body.classList.add("is-splitting");
    const move = (pointer) => {
        const rect = codePanel.getBoundingClientRect();
        if (rect.height <= 0) return;
        split.vars = clampVars((rect.bottom - pointer.clientY) / rect.height);
        applyVarHeight();
    };
    const stop = () => {
        varSplit.classList.remove("is-active");
        document.body.classList.remove("is-splitting");
        varSplit.removeEventListener("pointermove", move);
        varSplit.removeEventListener("pointerup", stop);
        varSplit.removeEventListener("pointercancel", stop);
        saveSplit(localStorage, split);
    };
    varSplit.addEventListener("pointermove", move);
    varSplit.addEventListener("pointerup", stop);
    varSplit.addEventListener("pointercancel", stop);
});

varSplit?.addEventListener("dblclick", () => {
    split.vars = DEFAULT_SPLIT.vars;
    saveSplit(localStorage, split);
    applyVarHeight();
});

splitter.addEventListener("dblclick", () => {
    if (isNarrow()) split.mobile = DEFAULT_SPLIT.mobile;
    else split.desktop = DEFAULT_SPLIT.desktop;
    saveSplit(localStorage, split);
    scheduleSplit();
});

window.addEventListener("pointermove", moveFileDrag);
window.addEventListener("pointerup", endFileDrag);
window.addEventListener("pointercancel", endFileDrag);
document.querySelector("#open-cpp").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const source = await file.text();
    const imported = importSource(files, source, file.name);
    saveFileStore(files, localStorage);
    renderFileTree();
    renderWelcome();
    location.hash = `#/file/${imported.file.id}`;
});

function activeSource() {
    return state.monaco?.getValue() ?? sourceFor(state.userFileId);
}

document.querySelector("#copy-code").addEventListener("click", async () => {
    const source = activeSource();
    try {
        await navigator.clipboard.writeText(payloadForDownload(source));
    } catch {
        const area = document.createElement("textarea");
        area.value = payloadForDownload(source);
        document.body.append(area);
        area.select();
        document.execCommand("copy");
        area.remove();
    }
    state.message = "已复制代码。";
    markDirty();
});

document.querySelector("#download-code").addEventListener("click", () => {
    const source = payloadForDownload(activeSource());
    const blob = new Blob([source], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = downloadFileName(currentFileName());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    state.message = "已开始下载。";
    markDirty();
});

document.querySelector("#sidebar-toggle").addEventListener("click", () => {
    sidebar.classList.toggle("is-open");
});
document.querySelector("#activity-files").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 860px)").matches) sidebar.classList.toggle("is-open");
});

window.addEventListener("hashchange", route);
window.__algvizBooted = true;
try {
    renderFileTree();
    renderWelcome();
    route();
    ensureFrame();
    preloadMonaco();
} catch (error) {
    const note = document.querySelector("#boot-note") || document.querySelector("#welcome-list");
    if (note) note.textContent = `页面没有画出来：${error.message || "脚本出错了"}`;
    console.error(error);
}

document.querySelector("#toggle-legend")?.addEventListener("click", () => {
    document.querySelector("#legend")?.classList.toggle("is-open");
});
document.querySelector("#toggle-vars")?.addEventListener("click", () => {
    document.querySelector("#var-panel")?.classList.toggle("is-open");
});
document.querySelector("#toggle-help")?.addEventListener("click", () => {
    document.querySelector(".editor-help")?.classList.toggle("is-open");
});
document.querySelector("#toggle-steps")?.addEventListener("click", () => {
    const table = document.querySelector("#step-table");
    if (!table) return;
    table.hidden = !table.hidden;
    if (!table.hidden) renderStepTable();
});
document.querySelector("#share-code")?.addEventListener("click", async () => {
    if (state.algo?.id !== "live") return;
    const source = state.monaco?.getValue() || sourceFor(state.userFileId);
    const url = `${location.origin}${location.pathname}${shareHash(source, [...state.breakpoints])}`;
    try {
        await navigator.clipboard.writeText(url);
        state.message = "分享链接已复制。别人打开后会看到这段代码。";
    } catch {
        location.hash = shareHash(source);
        state.message = "分享链接已经写进地址栏。";
    }
    markDirty();
});
document.querySelector("#condition")?.addEventListener("input", (event) => {
    saveCondition(event.target.value);
    state.hitCounter = 0;
    const note = document.querySelector("#condition-note");
    if (note) note.textContent = conditionError(state.condition);
    syncConditionWas();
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
function captureBoard() {
    const rect = canvas.getBoundingClientRect();
    const fit = Math.min(1, 640 / Math.max(1, rect.width), 480 / Math.max(1, rect.height));
    const width = Math.max(2, Math.round(rect.width * fit));
    const height = Math.max(2, Math.round(rect.height * fit));
    const board = document.createElement("canvas");
    board.width = width;
    board.height = height;
    const ctx = board.getContext("2d", { willReadFrequently: true });
    if (state.visual?.display) state.visual.shown = state.visual.display.slice();
    paintBoard(ctx, width, height, 0);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

async function exportAnimation() {
    if (state.playing) pause();
    if (!prepare() || !state.ops.length) {
        state.message = "还没有可以导出的步骤。";
        markDirty();
        return;
    }
    const cursor = state.cursor;
    const maxFrames = 90;
    const stride = Math.max(1, Math.ceil(state.ops.length / maxFrames));
    state.message = "正在把这一轮步骤画成动图…";
    markDirty();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const frames = [];
    try {
        state.visual = freshVisual();
        state.cursor = 0;
        frames.push(captureBoard());
        for (let index = 0; index < state.ops.length; index += 1) {
            applyOne(state.ops[index], false);
            state.cursor = index + 1;
            if ((index + 1) % stride === 0 || index === state.ops.length - 1) frames.push(captureBoard());
            if (index % 12 === 11) await new Promise((resolve) => setTimeout(resolve, 0));
        }
    } finally {
        state.visual = freshVisual();
        for (let index = 0; index < cursor; index += 1) applyOne(state.ops[index], false);
        state.cursor = cursor;
    }
    const gif = encodeGif(frames, 12);
    const blob = new Blob([gif], { type: "image/gif" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${currentFileName().replace(/\.cpp$/, "") || "algviz"}.gif`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    state.message = stride > 1
        ? `已导出 GIF 动图，共 ${frames.length} 帧。步骤较多，隔 ${stride} 步取了一帧。`
        : `已导出 GIF 动图，共 ${frames.length} 帧。`;
    markDirty();
}

document.querySelector("#export-png")?.addEventListener("click", () => {
    exportAnimation();
});
document.querySelector("#export-json")?.addEventListener("click", () => {
    const payload = state.ops.map((step, index) => ({
        step: index + 1,
        line: step.codeLine >= 0 ? step.codeLine + 1 : null,
        action: describeOp(state.algo?.id || "live", step),
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${currentFileName().replace(/\.cpp$/, "") || "algviz"}-steps.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
});
for (const [id, mode] of [["show-code", "show-code"], ["show-board", "show-board"], ["show-both", ""]]) {
    document.querySelector(`#${id}`)?.addEventListener("click", () => {
        workspace.classList.remove("show-code", "show-board");
        if (mode) workspace.classList.add(mode);
        for (const button of document.querySelectorAll(".view-switch button")) button.classList.toggle("is-on", button.id === id);
        state.monaco?.layout();
    });
}

function renderStepTable() {
    const body = document.querySelector("#step-rows");
    if (!body) return;
    body.replaceChildren();
    const limit = Math.min(state.ops.length, 300);
    for (let index = 0; index < limit; index += 1) {
        const step = state.ops[index];
        const row = document.createElement("tr");
        if (index + 1 === state.cursor) row.className = "is-current";
        const cells = [
            String(index + 1),
            step.codeLine >= 0 ? String(step.codeLine + 1) : "",
            describeOp(state.algo?.id || "live", step),
            (step.stack || []).join(" → "),
        ];
        for (const text of cells) {
            const cell = document.createElement("td");
            cell.textContent = text;
            row.append(cell);
        }
        row.addEventListener("click", () => seekTo(index + 1));
        body.append(row);
    }
    if (state.ops.length > limit) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = `还有 ${state.ops.length - limit} 步没有列出来。`;
        row.append(cell);
        body.append(row);
    }
}

codeList.addEventListener("click", (event) => {
    const target = event.target.closest("[data-fold]");
    if (!target || state.algo?.id === "live") return;
    const start = Number(target.dataset.fold);
    const next = new Set(state.codeCollapsed);
    if (next.has(start)) next.delete(start);
    else next.add(start);
    state.codeCollapsed = next;
    state.codeFolds.set(state.algo.id, next);
    applyCodeFolds();
});

document.querySelector("#font-down")?.addEventListener("click", () => applyFontSize(state.fontSize - FONT_STEP));
document.querySelector("#font-up")?.addEventListener("click", () => applyFontSize(state.fontSize + FONT_STEP));
paintFontControls();

if (!localStorage.getItem("algviz.hint.v1")) {
    const bubble = document.querySelector("#shortcut-bubble");
    if (bubble) {
        bubble.hidden = false;
        setTimeout(() => {
            bubble.hidden = true;
            localStorage.setItem("algviz.hint.v1", "1");
        }, 3000);
    }
}
