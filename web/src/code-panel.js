/**
 * 只读代码列表、折叠、统计数字、底部播放条的文字和状态栏。
 * 实时编辑不画这列代码，高亮交给 Monaco。
 */

import { api } from "./api.js";
import { dom, state } from "./session.js";
import { describeOp, edgeId } from "./algorithms.js";
import { presentCode } from "./cpp-view.js";
import { expandAround, foldRanges, hiddenLines } from "./fold.js";

function applyCodeFolds() {
    const hidden = hiddenLines(state.codeRanges, state.codeCollapsed);
    [...dom.codeList.children].forEach((item, index) => {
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
    dom.codeList.replaceChildren();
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
        dom.codeList.append(item);
    });
    applyCodeFolds();
}

function renderCode(line) {
    if (state.algo?.id === "live") {
        api.positionEditorHighlight(line);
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
    [...dom.codeList.children].forEach((item, index) => {
        item.classList.toggle("is-current", index === shown);
    });
    if (shown >= 0 && !dom.codeList.children[shown]?.hidden) {
        dom.codeList.children[shown]?.scrollIntoView({ block: "nearest" });
    }
}

function addStat(name, value) {
    const term = document.createElement("dt");
    term.textContent = name;
    const detail = document.createElement("dd");
    detail.textContent = value;
    dom.statsNode.append(term, detail);
}

function renderStats() {
    dom.statsNode.replaceChildren();
    const visual = state.visual;
    if (!visual) return;
    if (api.showingGraph()) {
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

    if (state.compare) {
        const a = state.compare.primary;
        const b = state.compare.secondary;
        addStat("规模", String(state.array?.values.length || 0));
        addStat(`A·${a.algo.name}`, `比 ${a.visual.compares ?? 0} / 换 ${a.visual.swaps ?? 0}`);
        addStat(`B·${b.algo.name}`, `比 ${b.visual.compares ?? 0} / 换 ${b.visual.swaps ?? 0}`);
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
    for (const button of dom.transportButtons) {
        if (button.dataset.action in enabled) button.disabled = !enabled[button.dataset.action];
    }
    const playingNow = state.playing;
    dom.playButton.classList.toggle("is-playing", playingNow);
    dom.playButton.querySelector(".icon-play").classList.toggle("is-off", playingNow);
    dom.playButton.querySelector(".icon-pause").classList.toggle("is-off", !playingNow);
    dom.playButton.title = playingNow ? "暂停" : "播放";
    dom.playButton.setAttribute("aria-label", playingNow ? "暂停" : "播放");
    const current = state.cursor;
    const total = state.prepared ? state.ops.length : 0;
    const stepText = `第 ${current} / ${total} 步`;
    dom.progressNode.textContent = stepText;
    dom.stepLabel.textContent = stepText;
    if (document.activeElement !== dom.stepRange) {
        dom.stepRange.max = String(Math.max(total, 1));
        dom.stepRange.value = String(Math.min(current, total));
        dom.stepRange.disabled = total === 0;
    }
    let statusText = "";
    if (state.message?.startsWith("动画停在")) statusText = state.message;
    else if (state.liveError && state.algo.id === "live") statusText = api.formatLiveError(state.liveError);
    else if (!state.prepared || state.cursor === 0) {
        statusText = state.message || (api.showingGraph() && state.graph && !state.graph.nodes.length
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
    api.paintWatch(step?.vars || state.liveVars);
    const logList = document.querySelector("#log-list");
    if (logList && logList.childElementCount !== state.logs.length) {
        logList.replaceChildren(...state.logs.map((text) => {
            const item = document.createElement("li");
            item.textContent = text;
            return item;
        }));
    }
    dom.captionNode.textContent = state.message && state.cursor === 0 ? state.algo.hint : (step ? describeOp(state.algo.id, step) : state.algo.hint);
    renderCode(step && step.codeLine >= 0 ? step.codeLine : -1);
    renderStats();
    if (state.algo?.id === "live") {
        api.renderVars();
        api.renderLegend();
    }
    if (!document.querySelector("#step-table")?.hidden) api.renderStepTable();
}

function paintStatus(text) {
    dom.statusNode.replaceChildren(document.createTextNode(text || ""));
    if (!String(text || "").startsWith("动画停在")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inline-reset";
    button.textContent = state.pendingEdit ? "重置并应用" : "重置";
    button.addEventListener("click", () => {
        const apply = state.pendingEdit;
        state.pendingEdit = null;
        api.reset();
        apply?.();
    });
    dom.statusNode.append(button);
}

Object.assign(api, {
    applyCodeFolds,
    buildCodeList,
    renderCode,
    addStat,
    renderStats,
    renderTransport,
    paintStatus,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
dom.codeList.addEventListener("click", (event) => {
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
