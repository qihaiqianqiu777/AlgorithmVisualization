/**
 * 把当前这一轮步骤导出成 GIF，或导出步骤表 JSON。
 * 导出过程会临时重放，结束后回到原来的那一步。
 */

import { api } from "./api.js";
import { dom, state } from "./session.js";
import { describeOp } from "./algorithms.js";
import { encodeGif } from "./gif.js";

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

// 导出时按步重放一遍抓帧，最后把画面恢复到导出前的那一步。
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
    state.message = "正在把这一轮步骤画成动图…";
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
    const gif = encodeGif(frames, 12);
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
        row.addEventListener("click", () => api.seekTo(index + 1));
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

Object.assign(api, {
    captureBoard,
    exportAnimation,
    renderStepTable,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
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
    link.download = `${api.currentFileName().replace(/\.cpp$/, "") || "algviz"}-steps.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
});
