/**
 * 首页演示和地址栏路由。
 * 介绍页的冒泡会自己循环。进入编辑器或预制算法后，这个循环会停掉。
 */

import { api } from "./api.js";
import {
    dom,
    files,
    reducedMotion,
    state,
} from "./session.js";
import {
    applyArrayStep,
    createArrayVisual,
    runBubble,
    settleArraySwap,
} from "./algorithms.js";
import { LIVE_ALGO, findAlgo } from "./catalog.js";
import { drawArray, visualsSettled } from "./draw.js";
import { decodeSource, parseRoute } from "./share.js";

let introTimer = 0;

function setIntroMode(on) {
    const intro = document.querySelector("#intro");
    const ide = document.querySelector(".ide");
    if (intro) intro.hidden = !on;
    if (ide) ide.hidden = on;
    if (on) startIntroDemo();
    else stopIntroDemo();
}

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

// 首页演示自己循环。这和编辑器里「写完代码不自动播放」是两件事，只在介绍页跑。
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

// 地址栏决定页面：空哈希是首页演示，#/live 和 #/file/… 打开编辑器，#/bubble 这类打开预制算法。
function route() {
    const parsed = parseRoute(location.hash);
    try {
        state.shareToken = parsed.code || "";
        state.shareCode = parsed.code && !parsed.code.startsWith("z:") ? decodeSource(parsed.code) : "";
        state.shareBreakpoints = parsed.breakpoints || [];
    } catch {
        state.shareToken = "";
        state.shareCode = "";
        state.shareBreakpoints = [];
    }
    const id = parsed.path;
    if (!id) {
        setIntroMode(true);
        dom.welcome.hidden = false;
        dom.stage.hidden = true;
        state.playing = false;
        if (state.algo?.id === "live") api.persistEditor();
        state.algo = null;
        state.userFileId = null;
        document.title = "算法可视化";
        return;
    }
    setIntroMode(false);
    dom.sidebar.classList.remove("is-open");
    if (id.startsWith("file/")) {
        const file = files.files.find((item) => item.id === id.slice(5));
        dom.welcome.hidden = Boolean(file);
        dom.stage.hidden = !file;
        if (!file) {
            state.playing = false;
            state.algo = null;
            state.userFileId = null;
            document.title = "算法可视化";
            api.renderTabs();
            return;
        }
        if (state.userFileId !== file.id || state.algo?.id !== "live") {
            api.persistEditor();
            state.userFileId = file.id;
            api.openAlgo(LIVE_ALGO);
        }
        api.renderTabs();
        api.ensureFrame();
        return;
    }
    const algo = findAlgo(id);
    dom.welcome.hidden = Boolean(algo);
    dom.stage.hidden = !algo;
    if (!algo) {
        api.persistEditor();
        state.playing = false;
        state.algo = null;
        state.userFileId = null;
        document.title = "算法可视化";
        api.renderTabs();
        return;
    }
    if (algo.id === "live" && state.userFileId) {
        api.persistEditor();
        state.userFileId = null;
        api.openAlgo(algo);
        api.renderTabs();
        api.ensureFrame();
        return;
    }
    const keep = state.keep;
    state.keep = null;
    if (algo.id === "live" && state.shareCode) {
        api.openAlgo(algo);
    } else if (!state.algo || state.algo.id !== algo.id || keep) {
        if (state.algo?.id === "live") api.persistEditor();
        state.userFileId = null;
        api.openAlgo(algo, keep);
    }
    api.renderTabs();
    api.ensureFrame();
}

Object.assign(api, {
    setIntroMode,
    stopIntroDemo,
    startIntroDemo,
    startIntroDemoNow,
    route,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
window.addEventListener("hashchange", route);
