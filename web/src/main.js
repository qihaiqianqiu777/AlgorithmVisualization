import {
    applyArrayStep,
    applyGraphStep,
    createArrayVisual,
    createGraphVisual,
    describeOp,
    edgeId,
    settleArraySwap,
} from "./algorithms.js";
import { CATALOG, GROUPS, LIVE_ALGO, findAlgo } from "./catalog.js";
import { liveLegend, presentCode } from "./cpp-view.js";
import { drawArray, drawGraph, drawStructures, drawTable, hitEdge, hitNode, prepareCanvas } from "./draw.js";
import {
    createGroup,
    createUserFile,
    deleteGroup,
    deleteUserFile,
    downloadFileName,
    groupOf,
    importSource,
    loadFileStore,
    moveFile,
    payloadForDownload,
    renameGroup,
    renameUserFile,
    saveFileStore,
    updateSource,
} from "./files.js";
import { toNorm } from "./geometry.js";
import { BUBBLE_SOURCE, LiveCodeError, QUEUE_BFS_SOURCE, STACK_DFS_SOURCE, runLiveCode, syncGraphSource } from "./fluxa-runner.js";
import { DEFAULT_SPLIT, clampShare, loadSplit, saveSplit, shareFromPointer } from "./split.js";
import {
    addEdge,
    addNode,
    compactGraph,
    emptyGraph,
    graphFromSample,
    moveNode,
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
    chromeDirty: true,
    liveError: null,
    liveKind: "array",
    liveTimer: 0,
    liveGraph: null,
    livePositions: null,
    liveVars: { locals: [], globals: [] },
    drawName: "",
    breakpoints: new Set(),
    breakArmed: 0,
    userFileId: null,
    monaco: null,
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
        state.chromeDirty = true;
        return;
    }
    state.monaco.setValue(result.source);
    persistEditor();
    compileLive(false);
    state.message = message || "图已写回代码，并重新运行。";
    state.chromeDirty = true;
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

function invalidate() {
    state.playing = false;
    state.wait = 0;
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
    state.visual = freshVisual();
    state.chromeDirty = true;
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
    state.algo = algo;
    state.playing = false;
    state.wait = 0;
    state.prepared = false;
    state.ops = [];
    state.cursor = 0;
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
    renderStageChrome();
    state.chromeDirty = true;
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
        if (!state.prepared) compileLive(false);
        return Boolean(!state.liveError && state.ops.length);
    }
    if (state.prepared) return state.ops.length > 0;
    state.ops = buildOps();
    state.cursor = 0;
    state.visual = freshVisual();
    state.prepared = true;
    state.chromeDirty = true;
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
    state.chromeDirty = true;
}

function play() {
    state.message = "";
    if (state.algo.id === "live" && state.liveError) {
        state.message = formatLiveError(state.liveError);
        state.chromeDirty = true;
        return;
    }
    if (!prepare()) {
        state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        state.chromeDirty = true;
        return;
    }
    if (state.cursor >= state.ops.length) replayTo(0);
    state.playing = true;
    state.wait = 0;
    state.chromeDirty = true;
}

function pause() {
    state.playing = false;
    state.wait = 0;
    state.chromeDirty = true;
}

function step() {
    state.message = "";
    if (state.playing) return;
    if (state.algo.id === "live" && state.liveError) {
        state.message = formatLiveError(state.liveError);
        state.chromeDirty = true;
        return;
    }
    if (!prepare()) {
        state.message = state.algo.kind === "graph" ? "至少加一个节点，才能运行。" : "先生成一组数据。";
        state.chromeDirty = true;
        return;
    }
    if (state.cursor >= state.ops.length) return;
    applyOne(state.ops[state.cursor], true);
    state.cursor += 1;
    state.chromeDirty = true;
}

function back() {
    if (state.playing || !state.prepared || state.cursor === 0) return;
    replayTo(state.cursor - 1);
}

function reset() {
    state.playing = false;
    state.wait = 0;
    state.message = "";
    if (!state.prepared) {
        state.visual = freshVisual();
        state.cursor = 0;
    } else {
        replayTo(0);
    }
    state.chromeDirty = true;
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
    lead.textContent = "算法在左侧文件树里。这里只放编辑和播放，不再把同一份列表重复一遍。";
    doc.append(title, lead);

    const start = document.createElement("section");
    start.className = "welcome-block";
    const startLabel = document.createElement("h2");
    startLabel.className = "welcome-label";
    startLabel.textContent = "开始";
    start.append(startLabel, welcomeRow("live", "live.cpp", "打开实时编辑"));
    const create = document.createElement("button");
    create.type = "button";
    create.className = "sidebar-action";
    create.textContent = "新建 .cpp";
    create.addEventListener("click", () => createAndOpenFile());
    start.append(create);
    doc.append(start);

    const how = document.createElement("section");
    how.className = "welcome-block";
    const howLabel = document.createElement("h2");
    howLabel.className = "welcome-label";
    howLabel.textContent = "怎么看";
    const graphNote = document.createElement("p");
    graphNote.textContent = "图算法：空白处点一下加节点，右键依次点两个节点连线。双击孤立节点或边会删掉。拖拽可以移动。";
    const codeNote = document.createElement("p");
    codeNote.textContent = "实时编辑里写 C++，停手后重算，不会自己播放。queue<int> 和 stack<int> 会在运行前换成 vector，行号不变。bool 数组里写成 true 的下标会把对应节点标成已访问。";
    const playNote = document.createElement("p");
    playNote.textContent = "空格播放或暂停，左右方向键单步，R 重置。Ctrl+F 在编辑器里查找。";
    how.append(howLabel, graphNote, codeNote, playNote);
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
    return treeEntries().filter((entry) => groupOf(files, entry.id) === groupId);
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
    fileTree.append(actions);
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
            state.chromeDirty = true;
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
        state.chromeDirty = true;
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
        state.chromeDirty = true;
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
                state.chromeDirty = true;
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
    document.querySelector("#algo-kicker").textContent = algo.english;
    document.querySelector("#algo-title").textContent = algo.name;
    document.querySelector("#algo-subtitle").textContent = algo.blurb;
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
                    state.message = "先点重置，才能换图。";
                    state.chromeDirty = true;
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
                    state.message = "先点重置，才能清空。";
                    state.chromeDirty = true;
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
                state.message = "先点重置，才能改目标。";
                state.chromeDirty = true;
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
        state.message = "先点重置，才能换数据。";
        state.chromeDirty = true;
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
                select.value = state.graph.directed ? "1" : "0";
                state.message = "先点重置，才能改边的方向。";
                state.chromeDirty = true;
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
                select.value = String(state.array.count);
                state.message = "先点重置，才能改数量。";
                state.chromeDirty = true;
                return;
            }
            state.array.count = Number(select.value);
            reshuffle();
        });
        label.append(document.createTextNode("数量"), select);
        options.append(label);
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
                select.value = String(state.array.windowSize);
                state.message = "先点重置，才能改窗口。";
                state.chromeDirty = true;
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
                input.value = String(state.array.target);
                state.message = "先点重置，才能改目标。";
                state.chromeDirty = true;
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
        codeList.replaceChildren();
        lines.forEach((text) => {
            const item = document.createElement("li");
            item.textContent = text;
            codeList.append(item);
        });
        state.codeAlgo = state.algo.id;
    }
    [...codeList.children].forEach((item, index) => {
        item.classList.toggle("is-current", index === shown);
    });
    if (shown >= 0) codeList.children[shown]?.scrollIntoView({ block: "nearest" });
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
    };
    for (const button of transportButtons) {
        button.disabled = !enabled[button.dataset.action];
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
    if (state.liveError && state.algo.id === "live") {
        statusNode.textContent = formatLiveError(state.liveError);
    } else if (!state.prepared || state.cursor === 0) {
        statusNode.textContent = state.message || (showingGraph() && state.graph && !state.graph.nodes.length
            ? "图是空的。点播放会说明原因，也可以先加节点。"
            : "可以改数据，然后播放或单步。");
    } else if (state.playing) {
        statusNode.textContent = `正在播放 ${current} / ${total}`;
    } else if (state.message?.includes("断点")) {
        statusNode.textContent = state.message;
    } else if (finished) {
        const last = state.ops[state.ops.length - 1];
        if (state.visual?.cycle) statusNode.textContent = "图里有环，排序停住了。";
        else if (last?.role === "empty" || last?.role === "partial" || last?.role === "forest") {
            statusNode.textContent = describeOp(state.algo.id, last);
        } else statusNode.textContent = `播放完成，共 ${total} 步。`;
    } else {
        statusNode.textContent = `暂停在第 ${current} 步，共 ${total} 步。`;
    }
    const step = state.cursor > 0 ? state.ops[state.cursor - 1] : null;
    captionNode.textContent = state.message && state.cursor === 0 ? state.algo.hint : (step ? describeOp(state.algo.id, step) : state.algo.hint);
    renderCode(step && step.codeLine >= 0 ? step.codeLine : -1);
    renderStats();
    if (state.algo?.id === "live") {
        renderVars();
        renderLegend();
    }
}

function route() {
    const id = location.hash.replace(/^#\/?/, "");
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
        return;
    }
    const keep = state.keep;
    state.keep = null;
    if (!state.algo || state.algo.id !== algo.id || keep) {
        if (state.algo?.id === "live") persistEditor();
        state.userFileId = null;
        openAlgo(algo, keep);
    }
    renderTabs();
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
    state.message = "先点重置，才能继续改。";
    state.chromeDirty = true;
    return false;
}

function connectFrom(id) {
    if (!guardEdit()) return;
    if (state.pendingId == null) {
        state.pendingId = id;
        state.message = `已选中节点 ${id}，再点另一个节点连线。`;
        state.chromeDirty = true;
        return;
    }
    if (state.pendingId === id) {
        state.pendingId = null;
        state.message = "已取消连线。";
        state.chromeDirty = true;
        return;
    }
    const result = addEdge(state.graph, state.pendingId, id, metricsNow());
    state.pendingId = null;
    state.message = result.ok ? "已连上一条边。" : result.reason;
    if (result.ok) changedGraph(state.message);
    else state.chromeDirty = true;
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
        state.chromeDirty = true;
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
                state.chromeDirty = true;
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
        state.chromeDirty = true;
    }
}

function frame(now) {
    requestAnimationFrame(frame);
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
                state.chromeDirty = true;
                break;
            }
            const step = state.ops[state.cursor];
            applyOne(step, true);
            state.cursor += 1;
            state.wait += Math.max(step.duration || 0.15, 0.12) / state.speed;
            state.chromeDirty = true;
            if (stopAtBreakpoint(step)) break;
        }
    }
    const view = prepareCanvas(canvas);
    const structures = currentStructures();
    const table = state.liveKind === "table" ? currentTable() : null;
    const barCount = state.visual?.display?.length || state.array?.values?.length || 0;
    const share = showingGraph() || Boolean(table) || barCount;
    const band = share && structures.length ? Math.min(view.height * 0.36, 24 + structures.length * 52) : 0;
    const mainHeight = Math.max(40, view.height - band);
    if (state.liveKind === "table") {
        drawTable(view.ctx, view.width, mainHeight, table || { name: state.drawName, rows: [] });
    } else if (showingGraph() && state.graph) {
        drawGraph(view.ctx, view.width, mainHeight, {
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
        drawArray(view.ctx, view.width, mainHeight, state.visual, now);
    } else if (!structures.length) {
        drawArray(view.ctx, view.width, view.height, state.visual, now);
    }
    if (structures.length) {
        view.ctx.save();
        if (band) view.ctx.translate(0, mainHeight);
        drawStructures(view.ctx, view.width, band || view.height, structures);
        view.ctx.restore();
    }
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

function stopAtBreakpoint(step) {
    if (state.algo?.id !== "live") return false;
    const line = (step?.codeLine ?? -1) + 1;
    if (line < 1 || !state.breakpoints.has(line)) {
        state.breakArmed = 0;
        return false;
    }
    if (state.breakArmed === line) return false;
    state.breakArmed = line;
    state.playing = false;
    state.wait = 0;
    state.message = `停在第 ${line} 行的断点。`;
    return true;
}

function rememberBreakpoints(lines) {
    const id = state.userFileId || "live";
    files.breakpoints[id] = lines;
    state.breakpoints = new Set(lines);
    try { saveFileStore(files, localStorage); } catch { /* 断点这次没写进本地存储。 */ }
}

function restoreBreakpoints() {
    const id = state.userFileId || "live";
    const lines = files.breakpoints[id] || [];
    state.breakpoints = new Set(lines);
    state.breakArmed = 0;
    state.monaco?.setBreakpoints(lines);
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
    codeHeading.textContent = "代码";
    workspace.classList.toggle("is-live", on);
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
    state.chromeDirty = true;
}

function currentStructures() {
    if (state.algo?.id !== "live" || !state.prepared || state.cursor <= 0) return [];
    return state.ops[state.cursor - 1]?.structures || [];
}

function currentTable() {
    if (state.algo?.id !== "live" || !state.prepared || state.cursor <= 0) return null;
    return state.ops[state.cursor - 1]?.table || null;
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
    state.monaco?.highlightLine(line >= 0 ? line + 1 : 0);
}

function compileLive(autoplay) {
    const source = state.monaco ? state.monaco.getValue() : BUBBLE_SOURCE;
    const previousKind = state.liveKind;
    const previousCursor = state.prepared ? state.cursor : 0;
    try {
        const result = runLiveCode(source);
        state.liveError = null;
        state.liveKind = result.kind;
        state.message = result.ops.length ? `已根据代码生成 ${result.ops.length} 步。点播放再看动画。` : "这段代码没有产生可以播放的步骤。";
        state.ops = result.ops;
        state.cursor = 0;
        state.prepared = true;
        state.wait = 0;
        state.playing = Boolean(autoplay && result.ops.length);
        state.breakArmed = 0;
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
        if (kept > 0) replayTo(kept);
    } catch (error) {
        state.playing = false;
        state.wait = 0;
        state.liveError = error instanceof LiveCodeError
            ? error
            : new LiveCodeError("这段代码没法运行", 1);
        state.message = "";
    }
    renderEditorChrome();
    renderLegend();
    if (state.liveKind !== previousKind) {
        renderTools();
        renderOptions();
    }
    state.chromeDirty = true;
}

function loadLiveExample(source) {
    state.livePositions = null;
    state.monaco?.setValue(source);
    persistEditor();
    compileLive(false);
    renderTools();
    renderOptions();
    renderLegend();
}

async function ensureMonaco(initial) {
    if (state.monaco) return state.monaco;
    const module = await import("../vendor/monaco.js");
    state.monaco = module.createCppEditor(monacoHost, initial, (value) => {
        if (state.algo?.id !== "live") return;
        updateSource(files, state.userFileId || "live", value);
        try { saveFileStore(files, localStorage); } catch { /* 这一次写不进本地存储。 */ }
        clearTimeout(state.liveTimer);
        state.liveTimer = setTimeout(() => compileLive(false), 450);
    }, (lines) => rememberBreakpoints(lines));
    return state.monaco;
}

async function openLive() {
    setEditorMode(true);
    const source = sourceFor(state.userFileId);
    await ensureMonaco(source);
    state.livePositions = null;
    if (state.monaco.getValue() !== source) state.monaco.setValue(source);
    restoreBreakpoints();
    compileLive(false);
    document.title = `${currentFileName()} · 算法可视化`;
    renderStageChrome();
    state.chromeDirty = true;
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
    state.chromeDirty = true;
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
    state.chromeDirty = true;
});

document.querySelector("#sidebar-toggle").addEventListener("click", () => {
    sidebar.classList.toggle("is-open");
});
document.querySelector("#activity-files").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 860px)").matches) sidebar.classList.toggle("is-open");
});

window.addEventListener("hashchange", route);
renderFileTree();
renderWelcome();
route();
requestAnimationFrame(frame);
