/**
 * 把当前这一轮步骤导出成 GIF（Worker 后台编码）、WebM 视频，或导出步骤表 JSON。
 * 步骤表支持关键词筛选与分页浏览，解除原先 300 行硬截断。
 */

import { api } from "./api.js";
import { dom, state } from "./session.js";
import { describeOp } from "./algorithms.js";
import { encodeGif } from "./gif.js";

const STEP_PAGE_SIZE = 100;
let stepPage = 0;
let stepFilter = "";
let gifWorker = null;
let gifWorkerFailed = false;
let gifJobSerial = 0;
const gifWaits = new Map();

function encodeGifAsync(frames, delayCs) {
    if (gifWorkerFailed || typeof Worker !== "function") {
        return Promise.resolve(encodeGif(frames, delayCs));
    }
    try {
        if (!gifWorker) {
            gifWorker = new Worker(new URL("./gif-worker.js", import.meta.url), { type: "module" });
            gifWorker.onmessage = (event) => {
                const { id, ok, bytes, message } = event.data || {};
                const job = gifWaits.get(id);
                if (!job) return;
                gifWaits.delete(id);
                if (ok) job.resolve(bytes);
                else job.reject(new Error(message || "GIF 编码失败"));
            };
            gifWorker.onerror = () => {
                gifWorkerFailed = true;
                gifWorker = null;
                for (const [, job] of gifWaits) job.reject(new Error("GIF Worker 启动失败"));
                gifWaits.clear();
            };
        }
        const id = ++gifJobSerial;
        return new Promise((resolve, reject) => {
            gifWaits.set(id, { resolve, reject });
            gifWorker.postMessage({ id, frames, delayCs });
        }).catch(() => encodeGif(frames, delayCs));
    } catch {
        gifWorkerFailed = true;
        return Promise.resolve(encodeGif(frames, delayCs));
    }
}

function captureBoard() {
    const rect = dom.canvas.getBoundingClientRect();
    const fit = Math.min(1, 640 / Math.max(1, rect.width), 480 / Math.max(1, rect.height));
    const width = Math.max(2, Math.round(rect.width * fit));
    const height = Math.max(2, Math.round(rect.height * fit));
    const board = document.createElement("canvas");
    board.width = width;
    board.height = height;
    const ctx = board.getContext("2d", { willReadFrequently: true });
    if (state.visual?.display) state.visual.shown = state.visual.display.slice();
    api.paintBoard(ctx, width, height, 0);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

// 导出时按步重放一遍抓帧，编码交给 gif-worker.js，最后恢复到导出前的那一步。
async function exportAnimation() {
    if (state.playing) api.pause();
    if (!api.prepare() || !state.ops.length) {
        state.message = "还没有可以导出的步骤。";
        api.markDirty();
        return;
    }
    const cursor = state.cursor;
    const maxFrames = 90;
    const stride = Math.max(1, Math.ceil(state.ops.length / maxFrames));
    state.message = "正在抓帧并后台编码 GIF…";
    api.markDirty();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const frames = [];
    try {
        state.visual = api.freshVisual();
        state.cursor = 0;
        frames.push(captureBoard());
        for (let index = 0; index < state.ops.length; index += 1) {
            api.applyOne(state.ops[index], false);
            state.cursor = index + 1;
            if ((index + 1) % stride === 0 || index === state.ops.length - 1) frames.push(captureBoard());
            if (index % 12 === 11) await new Promise((resolve) => setTimeout(resolve, 0));
        }
    } finally {
        state.visual = api.freshVisual();
        for (let index = 0; index < cursor; index += 1) api.applyOne(state.ops[index], false);
        state.cursor = cursor;
    }
    const gif = await encodeGifAsync(frames, 12);
    const blob = new Blob([gif], { type: "image/gif" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${api.currentFileName().replace(/\.cpp$/, "") || "algviz"}.gif`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    state.message = stride > 1
        ? `已导出 GIF 动图，共 ${frames.length} 帧。步骤较多，隔 ${stride} 步取了一帧。`
        : `已导出 GIF 动图，共 ${frames.length} 帧。`;
    api.markDirty();
}

// 导出高清 WebM 视频（需要浏览器支持 MediaRecorder + captureStream）
async function exportVideo() {
    if (state.playing) api.pause();
    if (!api.prepare() || !state.ops.length) {
        state.message = "还没有可以导出的步骤。";
        api.markDirty();
        return;
    }
    if (typeof MediaRecorder !== "function" || typeof dom.canvas.captureStream !== "function") {
        state.message = "当前浏览器不支持直接录制 WebM，已改用 GIF 导出。";
        api.markDirty();
        return exportAnimation();
    }
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
            ? "video/webm"
            : "";
    if (!mime) return exportAnimation();

    const cursor = state.cursor;
    const maxFrames = 180;
    const stride = Math.max(1, Math.ceil(state.ops.length / maxFrames));
    const rect = dom.canvas.getBoundingClientRect();
    const width = Math.max(2, Math.round(rect.width));
    const height = Math.max(2, Math.round(rect.height));
    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext("2d");
    const stream = offscreen.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    recorder.ondataavailable = (event) => {
        if (event.data?.size) chunks.push(event.data);
    };
    const done = new Promise((resolve) => {
        recorder.onstop = resolve;
    });
    state.message = "正在录制高清 WebM 视频…";
    api.markDirty();
    recorder.start();
    const drawFrame = () => {
        ctx.clearRect(0, 0, width, height);
        if (state.visual?.display) state.visual.shown = state.visual.display.slice();
        api.paintBoard(ctx, width, height, 0);
    };
    try {
        state.visual = api.freshVisual();
        state.cursor = 0;
        drawFrame();
        await new Promise((r) => setTimeout(r, 90));
        for (let index = 0; index < state.ops.length; index += 1) {
            api.applyOne(state.ops[index], false);
            state.cursor = index + 1;
            if ((index + 1) % stride === 0 || index === state.ops.length - 1) {
                drawFrame();
                await new Promise((r) => setTimeout(r, 90));
            }
        }
    } finally {
        recorder.stop();
        await done;
        state.visual = api.freshVisual();
        for (let index = 0; index < cursor; index += 1) api.applyOne(state.ops[index], false);
        state.cursor = cursor;
    }
    const blob = new Blob(chunks, { type: "video/webm" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${api.currentFileName().replace(/\.cpp$/, "") || "algviz"}.webm`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
    state.message = "已导出 WebM 视频。";
    api.markDirty();
}

export function sliceStepsPage(ops, algoId, query, page, pageSize = STEP_PAGE_SIZE) {
    const q = String(query || "").trim().toLowerCase();
    const matched = [];
    for (let index = 0; index < ops.length; index += 1) {
        const step = ops[index];
        const lineText = step.codeLine >= 0 ? String(step.codeLine + 1) : "";
        const action = describeOp(algoId || "live", step);
        const stack = (step.stack || []).join(" → ");
        if (q) {
            const hay = `${index + 1} ${lineText} ${action} ${stack}`.toLowerCase();
            if (!hay.includes(q)) continue;
        }
        matched.push({ index, lineText, action, stack });
    }
    const totalPages = Math.max(1, Math.ceil(matched.length / pageSize));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const start = safePage * pageSize;
    return {
        rows: matched.slice(start, start + pageSize),
        total: matched.length,
        page: safePage,
        totalPages,
    };
}

function renderStepTable() {
    const body = document.querySelector("#step-rows");
    if (!body) return;
    body.replaceChildren();
    const { rows, total, page, totalPages } = sliceStepsPage(
        state.ops,
        state.algo?.id || "live",
        stepFilter,
        stepPage,
    );
    stepPage = page;
    const pager = document.querySelector("#step-pager-info");
    if (pager) {
        pager.textContent = total
            ? `第 ${page + 1} / ${totalPages} 页（共 ${total} 步）`
            : "没有匹配的步骤";
    }
    const prevBtn = document.querySelector("#step-prev-page");
    const nextBtn = document.querySelector("#step-next-page");
    if (prevBtn) prevBtn.disabled = page <= 0;
    if (nextBtn) nextBtn.disabled = page >= totalPages - 1;

    for (const item of rows) {
        const row = document.createElement("tr");
        if (item.index + 1 === state.cursor) row.className = "is-current";
        for (const text of [String(item.index + 1), item.lineText, item.action, item.stack]) {
            const cell = document.createElement("td");
            cell.textContent = text;
            row.append(cell);
        }
        row.addEventListener("click", () => api.seekTo(item.index + 1));
        body.append(row);
    }
}

Object.assign(api, {
    captureBoard,
    exportAnimation,
    exportVideo,
    renderStepTable,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
document.querySelector("#export-png")?.addEventListener("click", () => {
    exportAnimation();
});
document.querySelector("#export-video")?.addEventListener("click", () => {
    exportVideo();
});
document.querySelector("#step-filter")?.addEventListener("input", (event) => {
    stepFilter = event.target.value || "";
    stepPage = 0;
    renderStepTable();
});
document.querySelector("#step-prev-page")?.addEventListener("click", () => {
    if (stepPage > 0) {
        stepPage -= 1;
        renderStepTable();
    }
});
document.querySelector("#step-next-page")?.addEventListener("click", () => {
    stepPage += 1;
    renderStepTable();
});
document.querySelector("#step-jump-cur")?.addEventListener("click", () => {
    if (!state.cursor) return;
    stepFilter = "";
    const input = document.querySelector("#step-filter");
    if (input) input.value = "";
    stepPage = Math.floor(Math.max(0, state.cursor - 1) / STEP_PAGE_SIZE);
    renderStepTable();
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
    link.download = `${api.currentFileName().replace(/\.cpp$/, "") || "algviz"}-steps.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
});
