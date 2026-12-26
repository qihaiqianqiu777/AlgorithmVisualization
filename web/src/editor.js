/**
 * Monaco 和实时编译。
 * 代码由 Fluxa-WebCP 在浏览器里解释，编辑器只做 C++ 高亮，不提供别的语言。
 * 停手、粘贴、载入示例之后都会重新编译，并且不会自己播放。
 * 编译尽量丢给 live-worker.js，Worker 起不来时再在主线程跑。
 */

import { api } from "./api.js";
import { dom, files, state } from "./session.js";
import { createArrayVisual, createGraphVisual } from "./algorithms.js";
import { BREAK_CLEAR } from "./breakpoints.js";
import {
    FONT_MAX,
    FONT_MIN,
    FONT_STEP,
    clampFontSize,
    saveFontSize,
} from "./editor-prefs.js";
import {
    downloadFileName,
    payloadForDownload,
    saveFileStore,
    updateSource,
} from "./files.js";
import {
    BUBBLE_SOURCE,
    LiveCodeError,
    drawSpecFromSource,
    runLiveCode,
} from "./fluxa-runner.js";
import { decodeSourceCompact, shareHashCompact } from "./share.js";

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

// 编译完成后停在第 0 步。同一份代码刚编译过、或本地记住了进度时，才跳回那一步，并且仍然不播放。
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
    state.liveStdout = result.stdout || "";
    state.callTree = result.callTree || [];
    state.lineHits = result.lineHits || {};
    if (result.treeView) {
        state.showHeapTree = true;
        state.showCallTree = false;
    }
    paintConsoleOutput();
    state.drawName = result.drawName || "";
    if ((result.drawNames || []).length > 1 && result.drawName) {
        state.message = `柱子画的是 vector<int> ${result.drawName}，其余 vector<int> 画在下面。`;
    }
    if (result.kind === "table") {
        state.graph = null;
        state.array = null;
        state.visual = { display: [], note: "" };
    } else if (result.kind === "graph" && result.graph) {
        state.graph = api.applyLivePositions(result.graph);
        api.saveLivePositions();
        state.array = null;
        state.visual = createGraphVisual();
    } else {
        state.graph = null;
        state.array = { values: result.values, count: result.values.length, target: 0, windowSize: 4 };
        state.visual = createArrayVisual(result.values);
        if (!result.values.length && result.drawName) state.visual.note = `${result.drawName} 还没有写入`;
    }
    const kept = !autoplay && previousCursor > 0 && previousCursor <= result.ops.length ? previousCursor : 0;
    const remembered = kept > 0 ? kept : api.storedCursor(source);
    if (remembered > 0 && remembered <= result.ops.length) {
        api.replayTo(remembered);
        if (kept === 0) state.message = `已回到上次的第 ${remembered} 步。点播放继续。`;
    }
}

function applyCompileError(error, source, options) {
    state.compiling = false;
    state.playing = false;
    state.wait = 0;
    state.liveStdout = "";
    state.callTree = [];
    state.lineHits = {};
    paintConsoleOutput();
    state.liveError = error instanceof LiveCodeError
        ? error
        : new LiveCodeError(error?.message || "这段代码没法运行", error?.line || 1, error?.column || 1);
    state.ops = [];
    state.cursor = 0;
    state.prepared = false;
    state.message = api.formatLiveError(state.liveError);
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
    api.renderEditorChrome();
    api.renderLegend();
    if (state.liveKind !== previousKind) {
        api.renderTools();
        api.renderOptions();
    }
    api.markDirty();
}

function paintConsoleOutput() {
    const out = document.querySelector("#stdout-output");
    if (!out) return;
    out.textContent = state.liveStdout ? state.liveStdout : "（无标准输出）";
}

function compileLiveNow(source, autoplay, previousKind, previousCursor, options) {
    try {
        applyCompileSuccess(runLiveCode(source, state.liveStdin), source, autoplay, previousCursor);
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

// autoplay 只有调用方显式传入才会播放。编辑器停手、粘贴、换示例传的都是 false。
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
    api.markDirty();
    const worker = ensureLiveWorker();
    if (!worker) {
        compileLiveNow(source, autoplay, previousKind, previousCursor, options);
        return;
    }
    const id = ++compileSerial;
    compileWaits.set(id, { source, autoplay, previousKind, previousCursor, options, generation });
    worker.postMessage({ id, source, stdin: state.liveStdin, generation });
}

function loadLiveExample(source) {
    state.livePositions = null;
    state.editorLine = -1;
    state.monaco?.setValue(source);
    api.persistEditor();
    compileLive(false);
    api.renderTools();
    api.renderOptions();
    api.renderLegend();
}

function paintFontControls() {
    const readout = document.querySelector("#font-size");
    const down = document.querySelector("#font-down");
    const up = document.querySelector("#font-up");
    if (readout) readout.textContent = String(state.fontSize);
    if (down) down.disabled = state.fontSize <= FONT_MIN;
    if (up) up.disabled = state.fontSize >= FONT_MAX;
    const size = `${state.fontSize}px`;
    dom.codeList.style.fontSize = size;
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
    dom.monacoHost.replaceChildren();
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
        ensureMonaco(api.sourceFor(state.userFileId)).then(() => {
            compileLive(false);
        }).catch(() => showEditorFailure());
    });
    note.append(document.createElement("br"), retry);
    dom.monacoHost.append(note);
}

async function loadMonacoModule() {
    try {
        return await import("../vendor/editor.js");
    } catch {
        return import(`../vendor/editor.js?retry=${Date.now()}`);
    }
}

function preloadMonaco() {
    const load = () => {
        loadMonacoModule().catch(() => { /* 打开实时编辑时会再试一次。 */ });
    };
    if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 1200 });
    else setTimeout(load, 300);
}

// 编辑器停手后才重编译。和上次差了 24 个字符以上当成粘贴，少等一会儿；否则大约等半秒。两种都不会自动播放。
async function ensureMonaco(initial) {
    if (state.monaco) return state.monaco;
    const module = await loadMonacoModule();
    if (state.monaco) return state.monaco;
    state.monaco = module.createCppEditor(dom.monacoHost, initial, (value) => {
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
    }, (lines) => api.rememberBreakpoints(lines), {
        fontSize: state.fontSize,
        onFontSize: (size) => applyFontSize(size, true),
    });
    state.monaco.setFontSize(state.fontSize);
    return state.monaco;
}

// 打开实时编辑：装上 Monaco、恢复断点，然后 compileLive(false)。失败只显示编辑器错误，不改播放状态以外的页面。
async function openLive() {
    const generation = state.liveGeneration;
    api.setEditorMode(true);
    state.message = "正在打开编辑器…";
    api.markDirty();
    const failTimer = setTimeout(() => {
        if (!state.monaco && dom.monacoHost.textContent.includes("编辑器加载中")) showEditorFailure();
    }, 8000);
    let source = api.sourceFor(state.userFileId);
    if (!state.shareCode && state.shareToken?.startsWith("z:")) {
        try {
            state.shareCode = await decodeSourceCompact(state.shareToken);
        } catch {
            state.shareCode = "";
        }
    }
    if (state.pendingLiveSource) {
        source = state.pendingLiveSource;
        state.pendingLiveSource = "";
        updateSource(files, state.userFileId || "live", source);
        try { saveFileStore(files, localStorage); } catch { /* 转换的代码这次没存下。 */ }
    } else if (state.shareCode) {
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
    api.restoreBreakpoints();
    compileLive(false, { generation, resetOnError: true });
    document.title = `${api.currentFileName()} · 算法可视化`;
    api.renderStageChrome();
    api.markDirty();
    requestAnimationFrame(() => {
        state.monaco?.setCompact(window.matchMedia("(max-width: 860px)").matches);
        state.monaco?.layout();
    });
}

function activeSource() {
    return state.monaco?.getValue() ?? api.sourceFor(state.userFileId);
}

Object.assign(api, {
    ensureLiveWorker,
    applyCompileSuccess,
    applyCompileError,
    publishCompile,
    compileLiveNow,
    finishCompileMessage,
    compileLive,
    loadLiveExample,
    paintFontControls,
    applyFontSize,
    showEditorFailure,
    loadMonacoModule,
    preloadMonaco,
    ensureMonaco,
    openLive,
    activeSource,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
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
    api.markDirty();
});

document.querySelector("#download-code").addEventListener("click", () => {
    const source = payloadForDownload(activeSource());
    const blob = new Blob([source], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = downloadFileName(api.currentFileName());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    state.message = "已开始下载。";
    api.markDirty();
});

document.querySelector("#share-code")?.addEventListener("click", async () => {
    if (state.algo?.id !== "live") return;
    const source = state.monaco?.getValue() || api.sourceFor(state.userFileId);
    const hash = await shareHashCompact(source, [...state.breakpoints]);
    const url = `${location.origin}${location.pathname}${hash}`;
    try {
        await navigator.clipboard.writeText(url);
        state.message = "分享链接已复制（已压缩）。别人打开后会看到这段代码。";
    } catch {
        location.hash = hash;
        state.message = "分享链接已经写进地址栏。";
    }
    api.markDirty();
});

document.querySelector("#font-down")?.addEventListener("click", () => applyFontSize(state.fontSize - FONT_STEP));
document.querySelector("#font-up")?.addEventListener("click", () => applyFontSize(state.fontSize + FONT_STEP));

document.querySelector("#stdin-input")?.addEventListener("input", (event) => {
    state.liveStdin = event.target.value || "";
    if (state.algo?.id !== "live") return;
    clearTimeout(state.liveTimer);
    state.liveTimer = setTimeout(() => {
        if (state.algo?.id === "live") compileLive(false);
    }, 350);
});
