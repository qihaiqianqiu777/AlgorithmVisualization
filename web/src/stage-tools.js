/**
 * 画布上方的工具按钮和算法选项（排序切换、数量、目标、有向边）。
 * 动画停在半路时不直接改数据，只把要做的事记下来，等重置后再做。
 */

import { api } from "./api.js";
import { dom, state } from "./session.js";
import { CATALOG, COMPLEXITY } from "./catalog.js";
import { liveLegend } from "./cpp-view.js";
import { BUBBLE_SOURCE, QUEUE_BFS_SOURCE, RECURSION_SOURCE, STACK_DFS_SOURCE } from "./fluxa-runner.js";
import { LIVE_PRESETS, liveSourceForAlgo } from "./live-templates.js";
import { emptyGraph, graphFromSample, parseIntList } from "./model.js";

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
    api.renderCode(-1);
}

function renderLegend() {
    dom.legendNode.replaceChildren();
    const items = state.algo.id === "live"
        ? liveLegend({
            graph: state.liveKind === "graph",
            structures: api.currentStructures(),
            drawName: state.drawName,
            table: state.liveKind === "table" ? api.currentTable() : null,
        })
        : state.algo.legend;
    for (const item of items) {
        const label = document.createElement("span");
        const swatch = document.createElement("i");
        swatch.className = item.line ? "swatch is-line" : "swatch";
        swatch.style.background = item.swatch;
        if (item.border) swatch.style.borderColor = item.border;
        label.append(swatch, document.createTextNode(item.label));
        dom.legendNode.append(label);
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

// 改图或改数据时如果动画停在半路，先把选择控件拨回去，等重置后再应用。
function openCurrentInLive() {
    const source = liveSourceForAlgo(state.algo?.id, {
        array: state.array,
        graph: state.graph,
    });
    if (!source) return;
    state.pendingLiveSource = source;
    state.shareBreakpoints = [];
    location.hash = "#/live";
}

function renderTools() {
    dom.tools.replaceChildren();
    if (state.algo.id === "live") {
        const treeBtn = actionButton(state.showCallTree ? "返回数据视图" : "调用树", () => {
            state.showCallTree = !state.showCallTree;
            if (state.showCallTree) state.showHeapTree = false;
            renderTools();
            api.markDirty();
        });
        treeBtn.classList.toggle("is-on", state.showCallTree);
        const presetSelect = document.createElement("select");
        presetSelect.className = "preset-select";
        presetSelect.setAttribute("aria-label", "选择高频算法模板");
        const firstOpt = document.createElement("option");
        firstOpt.value = "";
        firstOpt.textContent = "精选模板…";
        presetSelect.append(firstOpt);
        for (const preset of LIVE_PRESETS) {
            const opt = document.createElement("option");
            opt.value = preset.id;
            opt.textContent = preset.label;
            presetSelect.append(opt);
        }
        presetSelect.addEventListener("change", () => {
            const picked = LIVE_PRESETS.find((item) => item.id === presetSelect.value);
            presetSelect.value = "";
            if (!picked) return;
            state.showCallTree = picked.view === "calltree";
            state.showHeapTree = picked.view === "tree";
            api.loadLiveExample(picked.source);
        });
        dom.tools.append(
            actionButton("冒泡示例", () => { state.showCallTree = false; state.showHeapTree = false; api.loadLiveExample(BUBBLE_SOURCE); }),
            actionButton("队列广度优先", () => { state.showCallTree = false; state.showHeapTree = false; api.loadLiveExample(QUEUE_BFS_SOURCE); }),
            actionButton("栈深度优先", () => { state.showCallTree = false; state.showHeapTree = false; api.loadLiveExample(STACK_DFS_SOURCE); }),
            actionButton("递归调用树", () => { state.showCallTree = true; state.showHeapTree = false; api.loadLiveExample(RECURSION_SOURCE); }),
            presetSelect,
            treeBtn,
        );
        if (state.liveKind === "array") {
            const heapBtn = actionButton(state.showHeapTree ? "柱状图" : "堆树视图", () => {
                state.showHeapTree = !state.showHeapTree;
                if (state.showHeapTree) state.showCallTree = false;
                renderTools();
                api.markDirty();
            });
            heapBtn.classList.toggle("is-on", state.showHeapTree);
            dom.tools.append(heapBtn);
        }
        if (state.liveKind === "graph") {
            dom.tools.append(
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
        dom.tools.append(
            toolButton("add", "添加"),
            toolButton("connect", "连线"),
            toolButton("delete", "删除"),
            toolButton("move", "移动"),
        );
        if (state.algo.startable) dom.tools.append(toolButton("start", "起点"));
        dom.tools.append(
            actionButton("示例图", () => {
                if (api.editingLocked()) {
                    api.lockNotice("重置后会换上示例图。", () => {
                        state.graph = graphFromSample(state.algo.sample, {
                            directed: state.graph.directed,
                            weighted: state.algo.weighted,
                        });
                        state.pendingId = null;
                        state.message = "已换上示例图。";
                        api.invalidate();
                    });
                    return;
                }
                state.graph = graphFromSample(state.algo.sample, {
                    directed: state.graph.directed,
                    weighted: state.algo.weighted,
                });
                state.pendingId = null;
                state.message = "已换上示例图。";
                api.invalidate();
            }),
            actionButton("清空", () => {
                if (api.editingLocked()) {
                    api.lockNotice("重置后会清空画布。", () => {
                        state.graph = emptyGraph({
                            directed: state.graph.directed,
                            weighted: state.algo.weighted,
                        });
                        state.pendingId = null;
                        state.message = "画布已清空。";
                        api.invalidate();
                    });
                    return;
                }
                state.graph = emptyGraph({
                    directed: state.graph.directed,
                    weighted: state.algo.weighted,
                });
                state.pendingId = null;
                state.message = "画布已清空。";
                api.invalidate();
            }),
            actionButton("改代码试跑", () => openCurrentInLive()),
        );
        return;
    }

    dom.tools.append(
        actionButton("随机数据", () => reshuffle()),
        actionButton("改代码试跑", () => openCurrentInLive()),
    );
    if (state.algo.family === "binary") {
        dom.tools.append(actionButton("目标不在数组里", () => {
            if (api.editingLocked()) {
                const missing = state.array.values.includes(1) ? 2 : 1;
                api.lockNotice("重置后会换一个不在数组里的目标。", () => {
                    state.array.target = missing;
                    state.message = `目标改成了 ${missing}，数组里没有它。`;
                    api.invalidate();
                    renderOptions();
                });
                return;
            }
            const missing = state.array.values.includes(1) ? 2 : 1;
            state.array.target = missing;
            state.message = `目标改成了 ${missing}，数组里没有它。`;
            api.invalidate();
            renderOptions();
        }));
    }
}

function reshuffle() {
    if (api.editingLocked()) {
        api.lockNotice("重置后会换一组数据。", () => reshuffle());
        return;
    }
    const next = api.makeArray(state.algo, {
        count: state.array.count,
        windowSize: state.array.windowSize,
    });
    state.array.values = next.values;
    state.array.target = next.target;
    state.message = "已生成新数据。";
    api.invalidate();
    renderOptions();
}

function renderOptions() {
    dom.options.replaceChildren();
    const algo = state.algo;
    if (algo.id === "live") return;
    if (algo.directedToggle) {
        const label = document.createElement("label");
        label.className = "choice";
        const select = document.createElement("select");
        select.innerHTML = "<option value='0'>无向图</option><option value='1'>有向图</option>";
        select.value = state.graph.directed ? "1" : "0";
        select.addEventListener("change", () => {
            if (api.editingLocked()) {
                const wanted = select.value === "1";
                select.value = state.graph.directed ? "1" : "0";
                api.lockNotice("重置后可以改边的方向。", () => {
                    state.graph.directed = wanted;
                    state.message = wanted ? "现在是有向图，先点的节点指向后点的节点。" : "现在是无向图。";
                    api.invalidate();
                });
                return;
            }
            state.graph.directed = select.value === "1";
            state.message = state.graph.directed ? "现在是有向图，先点的节点指向后点的节点。" : "现在是无向图。";
            api.invalidate();
        });
        label.append(document.createTextNode("边"), select);
        dom.options.append(label);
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
        dom.options.append(label);

        const cmpLabel = document.createElement("label");
        cmpLabel.className = "choice";
        const cmpSelect = document.createElement("select");
        const offOpt = document.createElement("option");
        offOpt.value = "";
        offOpt.textContent = "关闭";
        cmpSelect.append(offOpt);
        for (const item of CATALOG.filter((entry) => entry.family === "sort" && entry.id !== algo.id)) {
            const opt = document.createElement("option");
            opt.value = item.id;
            opt.textContent = `对比 ${item.name}`;
            cmpSelect.append(opt);
        }
        cmpSelect.value = state.compareId && state.compareId !== algo.id ? state.compareId : "";
        cmpSelect.addEventListener("change", () => {
            const nextId = cmpSelect.value;
            const apply = () => {
                state.compareId = nextId;
                state.compare = null;
                state.message = nextId ? "已开启双算法并排对比模式。" : "已关闭对比模式。";
                api.invalidate();
                api.prepare();
            };
            if (api.editingLocked()) {
                cmpSelect.value = state.compareId || "";
                api.lockNotice("重置后会切换对比模式。", apply);
                return;
            }
            apply();
        });
        cmpLabel.append(document.createTextNode("对比"), cmpSelect);
        dom.options.append(cmpLabel);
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
            if (api.editingLocked()) {
                const wanted = Number(select.value);
                select.value = String(state.array.count);
                api.lockNotice("重置后可以改数据长度。", () => {
                    state.array.count = wanted;
                    reshuffle();
                });
                return;
            }
            state.array.count = Number(select.value);
            reshuffle();
        });
        label.append(document.createTextNode("数量"), select);
        dom.options.append(label);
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
                    api.markDirty();
                    return;
                }
                const apply = () => {
                    state.array.values = algo.family === "binary" ? [...values].sort((left, right) => left - right) : values.slice();
                    state.array.count = state.array.values.length;
                    if (!state.array.values.includes(state.array.target)) state.array.target = state.array.values[0];
                    state.message = `已换上你输入的 ${state.array.values.length} 个数。`;
                    api.invalidate();
                    renderOptions();
                };
                if (api.editingLocked()) {
                    api.lockNotice("重置后会换上你输入的数组。", apply);
                    return;
                }
                apply();
            });
            custom.append(document.createTextNode("数据"), field);
            dom.options.append(custom);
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
            if (api.editingLocked()) {
                const wanted = Number(select.value);
                select.value = String(state.array.windowSize);
                api.lockNotice("重置后可以改窗口长度。", () => {
                    state.array.windowSize = wanted;
                    state.message = `窗口长度改为 ${state.array.windowSize}。`;
                    api.invalidate();
                });
                return;
            }
            state.array.windowSize = Number(select.value);
            state.message = `窗口长度改为 ${state.array.windowSize}。`;
            api.invalidate();
        });
        label.append(document.createTextNode("窗口"), select);
        dom.options.append(label);
    }

    if (algo.family === "binary") {
        const label = document.createElement("label");
        label.className = "choice";
        const input = document.createElement("input");
        input.type = "number";
        input.value = String(state.array.target);
        input.style.width = "72px";
        input.addEventListener("change", () => {
            if (api.editingLocked()) {
                const wanted = Number(input.value);
                input.value = String(state.array.target);
                api.lockNotice("重置后可以换目标。", () => {
                    state.array.target = wanted;
                    state.message = `目标是 ${state.array.target}。`;
                    api.invalidate();
                });
                return;
            }
            state.array.target = Number(input.value);
            state.message = `目标是 ${state.array.target}。`;
            api.invalidate();
        });
        label.append(document.createTextNode("目标"), input);
        dom.options.append(label);
    }
}

Object.assign(api, {
    renderStageChrome,
    renderLegend,
    toolButton,
    actionButton,
    renderTools,
    reshuffle,
    renderOptions,
});
