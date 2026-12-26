/**
 * 代码区和画面之间的分隔条、变量区高度、文件拖拽、窄屏上的视图切换。
 * 比例记在 localStorage，双击恢复默认。
 */

import { api } from "./api.js";
import {
    dom,
    files,
    flags,
    split,
    state,
} from "./session.js";
import { groupOf, moveFile, saveFileStore } from "./files.js";
import { previewTable } from "./fluxa-runner.js";
import {
    DEFAULT_SPLIT,
    clampShare,
    clampVars,
    saveSplit,
    shareFromPointer,
} from "./split.js";

// 实时编辑显示 Monaco 和变量区，预制算法显示只读代码列表。两边共用同一块工作区。
function setEditorMode(on) {
    dom.editorWrap.hidden = !on;
    dom.codeList.hidden = on;
    dom.editorActions.hidden = !on;
    dom.varPanel.hidden = !on;
    if (dom.varSplit) dom.varSplit.hidden = !on;
    dom.codeHeading.textContent = "代码";
    dom.workspace.classList.toggle("is-live", on);
    dom.stage.classList.toggle("is-live", on);
    scheduleSplit();
}

function isNarrow() {
    return window.matchMedia("(max-width: 860px)").matches;
}

function applySplit() {
    const narrow = isNarrow();
    dom.workspace.classList.toggle("is-stacked", narrow);
    const codeFirst = dom.workspace.classList.contains("is-live");
    dom.codePanel.style.order = codeFirst ? "0" : "2";
    dom.splitter.style.order = "1";
    dom.canvasPanel.style.order = codeFirst ? "2" : "0";
    const rect = dom.workspace.getBoundingClientRect();
    const style = getComputedStyle(dom.workspace);
    const padStart = narrow ? parseFloat(style.paddingTop) : parseFloat(style.paddingLeft);
    const padEnd = narrow ? parseFloat(style.paddingBottom) : parseFloat(style.paddingRight);
    const inner = (narrow ? rect.height : rect.width) - padStart - padEnd;
    const min = narrow ? 140 : 220;
    const gutter = narrow ? 10 : 6;
    const share = narrow ? split.mobile : split.desktop;
    dom.splitter.title = narrow ? "拖动调整高度，双击恢复" : "拖动调整大小，双击恢复";
    dom.splitter.setAttribute("aria-orientation", narrow ? "horizontal" : "vertical");
    if (inner < min * 2 + gutter) return;
    const available = inner - gutter;
    const used = clampShare(share, available, min);
    const codePx = Math.round(available * used);
    dom.codePanel.style.flex = `0 0 ${codePx}px`;
    dom.canvasPanel.style.flex = `0 0 ${available - codePx}px`;
    dom.splitter.setAttribute("aria-valuenow", String(Math.round(used * 100)));
    applyVarHeight();
}

function applyVarHeight() {
    if (!dom.varPanel || dom.varPanel.hidden || !dom.codePanel) return;
    const total = dom.codePanel.clientHeight;
    if (total < 220) return;
    const height = Math.round(total * clampVars(split.vars));
    const clamped = Math.max(96, Math.min(total - 180, height));
    dom.varPanel.style.flex = `0 0 ${clamped}px`;
    dom.varPanel.style.height = `${clamped}px`;
    dom.varPanel.style.maxHeight = "none";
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
    flags.fileDrag = { id, name, x: event.clientX, y: event.clientY, moved: false, pointerId: event.pointerId };
}

function moveFileDrag(event) {
    if (!flags.fileDrag || event.pointerId !== flags.fileDrag.pointerId) return;
    if (!flags.fileDrag.moved && Math.hypot(event.clientX - flags.fileDrag.x, event.clientY - flags.fileDrag.y) < 6) return;
    if (!flags.fileDrag.moved) {
        flags.fileDrag.moved = true;
        document.body.classList.add("is-file-drag");
        dom.dragGhost.hidden = false;
        dom.dragGhost.textContent = flags.fileDrag.name;
    }
    dom.dragGhost.style.left = `${event.clientX + 12}px`;
    dom.dragGhost.style.top = `${event.clientY + 12}px`;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-group]");
    for (const node of dom.fileTree.querySelectorAll("[data-group]")) {
        node.classList.toggle("is-drop", node === target);
    }
}

// 松手时浏览器还会补一次 click。suppressClick 把这一下吃掉，避免刚拖完又打开文件。
function endFileDrag(event) {
    if (!flags.fileDrag || event.pointerId !== flags.fileDrag.pointerId) return;
    const drag = flags.fileDrag;
    flags.fileDrag = null;
    dom.dragGhost.hidden = true;
    document.body.classList.remove("is-file-drag");
    const marked = dom.fileTree.querySelector("[data-group].is-drop");
    for (const node of dom.fileTree.querySelectorAll(".is-drop")) node.classList.remove("is-drop");
    if (!drag.moved) return;
    flags.suppressClick = true;
    setTimeout(() => { flags.suppressClick = false; }, 0);
    if (!marked || marked.dataset.group === groupOf(files, drag.id)) return;
    const result = moveFile(files, drag.id, marked.dataset.group);
    if (!result.ok) state.message = result.reason;
    else saveFileStore(files, localStorage);
    api.renderFileTree();
    api.markDirty();
}

// 第 0 步还没有执行结果，队列和栈先不画。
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
        dom.varPanel.hidden = true;
        return;
    }
    dom.varPanel.hidden = false;
    const snapshot = state.cursor > 0
        ? (state.ops[state.cursor - 1]?.vars || state.liveVars)
        : state.liveVars;
    dom.varList.replaceChildren();
    const stack = state.cursor > 0 ? (state.ops[state.cursor - 1]?.stack || []) : [];
    if (stack.length) {
        const title = document.createElement("div");
        title.className = "var-label";
        title.textContent = "调用栈";
        dom.varList.append(title);
        stack.forEach((name, index) => {
            const row = document.createElement("div");
            row.className = "var-row";
            const mark = document.createElement("span");
            mark.textContent = index === stack.length - 1 ? "当前" : "调用";
            const value = document.createElement("span");
            value.textContent = name;
            row.append(mark, value);
            dom.varList.append(row);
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
        dom.varList.append(title);
        for (const item of items) {
            const row = document.createElement("div");
            row.className = "var-row";
            const name = document.createElement("span");
            name.textContent = item.name;
            const value = document.createElement("span");
            value.textContent = item.value;
            row.append(name, value);
            dom.varList.append(row);
        }
    }
    if (!any) {
        const empty = document.createElement("p");
        empty.className = "var-empty";
        empty.textContent = state.cursor === 0 ? "还没执行到变量。" : "这一步没有变量。";
        dom.varList.append(empty);
    }
    const hotspots = Object.entries(state.lineHits || {})
        .map(([line, count]) => ({ line: Number(line), count: Number(count) }))
        .filter((item) => item.line > 0 && item.count > 0)
        .sort((a, b) => b.count - a.count || a.line - b.line)
        .slice(0, 5);
    if (hotspots.length) {
        const maxCount = hotspots[0].count || 1;
        const title = document.createElement("div");
        title.className = "var-label";
        title.textContent = "热点行 (Top 5)";
        dom.varList.append(title);
        for (const item of hotspots) {
            const row = document.createElement("button");
            row.type = "button";
            row.className = "var-row hotspot-row";
            row.title = `点击定位到第 ${item.line} 行`;
            const lineSpan = document.createElement("span");
            lineSpan.textContent = `L${item.line}`;
            const barWrap = document.createElement("span");
            barWrap.className = "hotspot-bar";
            const fill = document.createElement("i");
            fill.style.width = `${Math.max(8, Math.round((item.count / maxCount) * 100))}%`;
            barWrap.append(fill);
            const countSpan = document.createElement("span");
            countSpan.textContent = `${item.count}×`;
            row.append(lineSpan, barWrap, countSpan);
            row.addEventListener("click", () => {
                state.monaco?.highlightLine(item.line);
            });
            dom.varList.append(row);
        }
    }
}

function renderEditorChrome() {
    if (state.liveError) {
        dom.editorError.hidden = false;
        dom.editorError.textContent = api.formatLiveError(state.liveError);
        state.monaco?.setError(state.liveError.line, state.liveError.column, api.formatLiveError(state.liveError));
    } else {
        dom.editorError.hidden = true;
        dom.editorError.textContent = "";
        state.monaco?.setError(0);
    }
}

function positionEditorHighlight(line) {
    const next = line >= 0 ? line + 1 : 0;
    if (state.editorLine === next) return;
    state.editorLine = next;
    state.monaco?.highlightLine(next);
}

Object.assign(api, {
    setEditorMode,
    isNarrow,
    applySplit,
    applyVarHeight,
    scheduleSplit,
    startFileDrag,
    moveFileDrag,
    endFileDrag,
    currentStructures,
    currentTable,
    renderVars,
    renderEditorChrome,
    positionEditorHighlight,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
window.addEventListener("resize", () => {
    state.monaco?.setCompact(isNarrow());
    scheduleSplit();
});

dom.splitter.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dom.splitter.setPointerCapture(event.pointerId);
    dom.splitter.classList.add("is-active");
    document.body.classList.add("is-splitting");
    const move = (pointer) => {
        const narrow = isNarrow();
        const rect = dom.workspace.getBoundingClientRect();
        const share = shareFromPointer({
            start: narrow ? rect.top : rect.left,
            size: narrow ? rect.height : rect.width,
            client: narrow ? pointer.clientY : pointer.clientX,
            codeFirst: dom.workspace.classList.contains("is-live"),
            min: narrow ? 140 : 220,
        });
        if (narrow) split.mobile = share;
        else split.desktop = share;
        applySplit();
        state.monaco?.layout();
    };
    const stop = () => {
        dom.splitter.classList.remove("is-active");
        document.body.classList.remove("is-splitting");
        dom.splitter.removeEventListener("pointermove", move);
        dom.splitter.removeEventListener("pointerup", stop);
        dom.splitter.removeEventListener("pointercancel", stop);
        saveSplit(localStorage, split);
        state.monaco?.layout();
    };
    dom.splitter.addEventListener("pointermove", move);
    dom.splitter.addEventListener("pointerup", stop);
    dom.splitter.addEventListener("pointercancel", stop);
});

dom.varSplit?.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || dom.varSplit.hidden) return;
    event.preventDefault();
    dom.varSplit.setPointerCapture(event.pointerId);
    dom.varSplit.classList.add("is-active");
    document.body.classList.add("is-splitting");
    const move = (pointer) => {
        const rect = dom.codePanel.getBoundingClientRect();
        if (rect.height <= 0) return;
        split.vars = clampVars((rect.bottom - pointer.clientY) / rect.height);
        applyVarHeight();
    };
    const stop = () => {
        dom.varSplit.classList.remove("is-active");
        document.body.classList.remove("is-splitting");
        dom.varSplit.removeEventListener("pointermove", move);
        dom.varSplit.removeEventListener("pointerup", stop);
        dom.varSplit.removeEventListener("pointercancel", stop);
        saveSplit(localStorage, split);
    };
    dom.varSplit.addEventListener("pointermove", move);
    dom.varSplit.addEventListener("pointerup", stop);
    dom.varSplit.addEventListener("pointercancel", stop);
});

dom.varSplit?.addEventListener("dblclick", () => {
    split.vars = DEFAULT_SPLIT.vars;
    saveSplit(localStorage, split);
    applyVarHeight();
});

dom.splitter.addEventListener("dblclick", () => {
    if (isNarrow()) split.mobile = DEFAULT_SPLIT.mobile;
    else split.desktop = DEFAULT_SPLIT.desktop;
    saveSplit(localStorage, split);
    scheduleSplit();
});

window.addEventListener("pointermove", moveFileDrag);
window.addEventListener("pointerup", endFileDrag);
window.addEventListener("pointercancel", endFileDrag);

for (const [id, mode] of [["show-code", "show-code"], ["show-board", "show-board"], ["show-both", ""]]) {
    document.querySelector(`#${id}`)?.addEventListener("click", () => {
        dom.workspace.classList.remove("show-code", "show-board");
        if (mode) dom.workspace.classList.add(mode);
        for (const button of document.querySelectorAll(".view-switch button")) button.classList.toggle("is-on", button.id === id);
        state.monaco?.layout();
    });
}
