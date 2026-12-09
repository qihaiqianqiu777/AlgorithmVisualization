import {
    applyArrayStep,
    applyGraphStep,
    createArrayVisual,
    createGraphVisual,
    describeOp,
    edgeId,
    settleArraySwap,
} from "./algorithms.js";
import { CATALOG, GROUPS, findAlgo } from "./catalog.js";
import { drawArray, drawGraph, hitEdge, hitNode, prepareCanvas } from "./draw.js";
import { toNorm } from "./geometry.js";
import { BFS_SOURCE, BUBBLE_SOURCE, LiveCodeError, runLiveCode } from "./fluxa-runner.js";
import {
    addEdge,
    addNode,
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
const canvas = document.querySelector("#board");
const speedInput = document.querySelector("#speed");
const speedLabel = document.querySelector("#speed-label");
const transportButtons = [...document.querySelectorAll(".transport button")];

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
    algo: null,
    graph: null,
    array: null,
    ops: [],
    cursor: 0,
    playing: false,
    speed: 1,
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
    button.addEventListener("click", () => {
        openFile(id);
    });
    return button;
}

function openFile(id) {
    location.hash = `#/${id}`;
}

function renderWelcome() {
    const root = document.querySelector("#welcome-list");
    root.replaceChildren();

    const start = document.createElement("section");
    start.className = "welcome-block";
    const startLabel = document.createElement("h2");
    startLabel.className = "welcome-label";
    startLabel.textContent = "开始";
    const startNote = document.createElement("p");
    startNote.className = "welcome-note";
    startNote.textContent = "写 C++，停手后画面重跑。Ctrl+F 查找。";
    start.append(startLabel, startNote, welcomeRow("live", "live.cpp", "实时编辑"));
    root.append(start);

    for (const group of GROUPS) {
        const block = document.createElement("section");
        block.className = "welcome-block";
        const label = document.createElement("h2");
        label.className = "welcome-label";
        label.textContent = group.title;
        block.append(label);
        for (const algo of CATALOG.filter((item) => item.group === group.id)) {
            block.append(welcomeRow(algo.id, `${algo.id}.cpp`, algo.name));
        }
        root.append(block);
    }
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

function renderFileTree() {
    fileTree.replaceChildren();
    fileTree.append(fileButton("live", "live.cpp", true));
    for (const group of GROUPS) {
        const folder = document.createElement("div");
        folder.className = "folder";
        const title = document.createElement("div");
        title.className = "folder-name";
        title.textContent = group.title;
        folder.append(title);
        for (const algo of CATALOG.filter((item) => item.group === group.id)) {
            folder.append(fileButton(algo.id, `${algo.id}.cpp`, false));
        }
        fileTree.append(folder);
    }
}

function renderTabs() {
    tabs.replaceChildren();
    const tab = document.createElement("div");
    tab.className = "tab";
    const fileName = state.algo ? (state.algo.id === "live" ? "live.cpp" : `${state.algo.id}.cpp`) : "欢迎";
    tab.textContent = fileName;
    tabs.append(tab);
    statusFile.textContent = state.algo ? fileName : "就绪";
    for (const button of fileTree.querySelectorAll(".file")) {
        button.classList.toggle("is-active", button.dataset.file === (state.algo?.id || ""));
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
    const items = state.algo.id === "live" && state.liveKind === "graph"
        ? state.algo.graphLegend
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
            actionButton("遍历示例", () => loadLiveExample(BFS_SOURCE)),
        );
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
    if (state.codeAlgo !== state.algo.id) {
        codeList.replaceChildren();
        state.algo.code.forEach((text) => {
            const item = document.createElement("li");
            item.textContent = text;
            codeList.append(item);
        });
        state.codeAlgo = state.algo.id;
    }
    [...codeList.children].forEach((item, index) => {
        item.classList.toggle("is-current", index === line);
    });
    if (line >= 0) codeList.children[line]?.scrollIntoView({ block: "nearest" });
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
        play: hasData && !state.playing,
        pause: state.playing,
        step: hasData && !state.playing && (!state.prepared || state.cursor < state.ops.length),
        reset: state.prepared && state.ops.length > 0,
    };
    for (const button of transportButtons) {
        button.disabled = !enabled[button.dataset.action];
    }
    const current = state.cursor;
    const total = state.prepared ? state.ops.length : 0;
    progressNode.textContent = finished ? `完成 ${current} / ${total}` : `${current} / ${total}`;
    if (state.liveError && state.algo.id === "live") {
        statusNode.textContent = formatLiveError(state.liveError);
    } else if (!state.prepared || state.cursor === 0) {
        statusNode.textContent = state.message || (showingGraph() && state.graph && !state.graph.nodes.length
            ? "图是空的。点播放会说明原因，也可以先加节点。"
            : "可以改数据，然后播放或单步。");
    } else if (state.playing) {
        statusNode.textContent = `正在播放 ${current} / ${total}`;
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
}

function route() {
    const id = location.hash.replace(/^#\/?/, "");
    const algo = findAlgo(id);
    sidebar.classList.remove("is-open");
    welcome.hidden = Boolean(algo);
    stage.hidden = !algo;
    if (!algo) {
        state.playing = false;
        state.algo = null;
        document.title = "算法可视化";
        renderTabs();
        return;
    }
    const keep = state.keep;
    state.keep = null;
    if (!state.algo || state.algo.id !== algo.id || keep) openAlgo(algo, keep);
    renderTabs();
}

function boardPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function currentHit(point) {
    const metrics = metricsNow();
    if (state.algo.kind !== "graph") return { node: null, edge: null, metrics };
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
    if (result.ok) invalidate();
    else state.chromeDirty = true;
}

function onPointerDown(event) {
    if (stage.hidden || state.algo.kind !== "graph") return;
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
    if (state.algo?.kind === "graph") {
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
    if (moveNode(state.graph, state.pointer.node.id, next.x, next.y, metrics)) invalidate();
}

function onPointerUp(event) {
    const drag = state.pointer;
    if (!drag || event.pointerId !== drag.id) return;
    state.pointer = null;
    if (drag.moved || state.algo.kind !== "graph") return;
    const point = boardPoint(event);
    if (state.tool === "delete") {
        if (!guardEdit()) return;
        if (drag.node) {
            removeNode(state.graph, drag.node.id);
            state.message = `已删除节点 ${drag.node.id}。`;
            if (state.pendingId === drag.node.id) state.pendingId = null;
            invalidate();
        } else if (drag.edge) {
            removeEdge(state.graph, drag.edge.from, drag.edge.to);
            state.message = "已删除这条边。";
            invalidate();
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
        state.message = `起点改成节点 ${drag.node.id}。`;
        invalidate();
        return;
    }
    if (state.tool !== "add" && state.tool !== "move") return;
    const now = performance.now();
    if (drag.node) {
        if (state.lastTap && state.lastTap.kind === "node" && state.lastTap.id === drag.node.id && now - state.lastTap.time < 320) {
            if (!guardEdit()) return;
            const result = removeNode(state.graph, drag.node.id, { isolatedOnly: true });
            state.message = result.ok ? `已删除节点 ${drag.node.id}。` : result.reason;
            if (result.ok) invalidate();
            else state.chromeDirty = true;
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
            state.message = "已删除这条边。";
            invalidate();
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
    state.message = node ? `已添加节点 ${node.id}。` : "这里离别的节点太近了。";
    if (node) invalidate();
    else state.chromeDirty = true;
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
        }
    }
    const view = prepareCanvas(canvas);
    if (showingGraph() && state.graph) {
        drawGraph(view.ctx, view.width, view.height, {
            model: state.graph,
            visual: state.visual,
            pendingId: state.pendingId,
            pointer: state.pendingId != null ? state.pointerPos : null,
            hoverId: state.hoverId,
            directed: state.graph.directed,
            weighted: state.algo.weighted,
            showDistance: state.algo.id === "dijkstra",
        }, now);
    } else {
        drawArray(view.ctx, view.width, view.height, state.visual, now);
    }
    if (state.chromeDirty) {
        renderTransport();
        state.chromeDirty = false;
    }
}

for (const button of transportButtons) {
    button.addEventListener("click", () => {
        const action = button.dataset.action;
        if (action === "play") play();
        if (action === "pause") pause();
        if (action === "step") step();
        if (action === "backstep") back();
        if (action === "reset") reset();
    });
}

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
    codeHeading.textContent = on ? "代码" : "伪代码";
    workspace.classList.toggle("is-live", on);
}

function renderEditorChrome() {
    if (state.liveError) {
        editorError.hidden = false;
        editorError.textContent = formatLiveError(state.liveError);
    } else {
        editorError.hidden = true;
        editorError.textContent = "";
    }
}

function positionEditorHighlight(line) {
    state.monaco?.highlightLine(line >= 0 ? line + 1 : 0);
}

function compileLive(autoplay) {
    const source = state.monaco ? state.monaco.getValue() : BUBBLE_SOURCE;
    const previousKind = state.liveKind;
    try {
        const result = runLiveCode(source);
        state.liveError = null;
        state.liveKind = result.kind;
        state.message = result.ops.length ? `已根据代码生成 ${result.ops.length} 步。` : "这段代码没有产生可以播放的步骤。";
        state.ops = result.ops;
        state.cursor = 0;
        state.prepared = true;
        state.wait = 0;
        state.playing = Boolean(autoplay && result.ops.length);
        if (result.kind === "graph" && result.graph) {
            state.graph = result.graph;
            state.visual = createGraphVisual();
        } else {
            state.array = { values: result.values, count: result.values.length, target: 0, windowSize: 4 };
            state.visual = createArrayVisual(result.values);
        }
    } catch (error) {
        state.playing = false;
        state.wait = 0;
        state.liveError = error instanceof LiveCodeError
            ? error
            : new LiveCodeError("这段代码没法运行", 1);
        state.message = "";
    }
    renderEditorChrome();
    if (state.liveKind !== previousKind) {
        renderOptions();
        renderLegend();
    }
    state.chromeDirty = true;
}

function loadLiveExample(source) {
    state.monaco?.setValue(source);
    compileLive(true);
    renderOptions();
    renderLegend();
}

async function ensureMonaco() {
    if (state.monaco) return state.monaco;
    const module = await import("../vendor/monaco.js");
    state.monaco = module.createCppEditor(monacoHost, BUBBLE_SOURCE, () => {
        if (state.algo?.id !== "live") return;
        clearTimeout(state.liveTimer);
        state.liveTimer = setTimeout(() => compileLive(true), 450);
    });
    return state.monaco;
}

async function openLive() {
    setEditorMode(true);
    await ensureMonaco();
    if (!state.monaco.getValue().trim()) state.monaco.setValue(BUBBLE_SOURCE);
    compileLive(true);
    document.title = "live.cpp · 算法可视化";
    renderStageChrome();
    state.chromeDirty = true;
    requestAnimationFrame(() => state.monaco?.layout());
}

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
