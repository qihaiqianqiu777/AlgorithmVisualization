/**
 * 页面入口。
 * 具体交互在按职责拆开的模块里。这里只负责把它们装上，再按原来的顺序启动：
 * 先画文件树和欢迎页，再按地址栏打开文件，最后预热编辑器。
 * 共享状态在 session.js，跨模块调用走 api.js。
 */
import "./session.js";
import "./frame.js";
import "./playback.js";
import "./explorer.js";
import "./stage-tools.js";
import "./code-panel.js";
import "./intro.js";
import "./canvas-edit.js";
import "./layout.js";
import "./editor.js";
import "./export-ui.js";
import { api } from "./api.js";

// 先标上已启动，index.html 里的超时提示就不会把正常页面盖掉。
window.__algvizBooted = true;
try {
    api.renderFileTree();
    api.renderWelcome();
    api.route();
    api.ensureFrame();
    api.preloadMonaco();
} catch (error) {
    const note = document.querySelector("#boot-note") || document.querySelector("#welcome-list");
    if (note) note.textContent = `页面没有画出来：${error.message || "脚本出错了"}`;
    console.error(error);
}

// 窄屏上这几个按钮展开被收起来的图例、变量、语法和步骤表。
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
    if (!table.hidden) api.renderStepTable();
});

api.paintFontControls();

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

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}
