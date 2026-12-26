/**
 * 左侧文件树、欢迎页和顶部标签。
 * 内置算法、live.cpp 和用户自己的 .cpp 都从这里打开，打开动作只改地址栏，真正切文件的是 intro.js 的 route。
 */

import { api } from "./api.js";
import {
    dom,
    files,
    flags,
    state,
} from "./session.js";
import { CATALOG, GROUPS } from "./catalog.js";
import {
    createGroup,
    createUserFile,
    deleteGroup,
    deleteUserFile,
    groupOf,
    exportWorkspaceJson,
    importSource,
    mergeWorkspaceJson,
    matchesFileQuery,
    renameGroup,
    renameUserFile,
    saveFileStore,
} from "./files.js";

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
    button.addEventListener("pointerdown", (event) => api.startFileDrag(event, id, filename));
    button.addEventListener("click", (event) => {
        if (flags.suppressClick) {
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
    lead.textContent = "在浏览器里写 C++，看算法一步一步走。不用安装，不用上传。";
    doc.append(title, lead);

    const actions = document.createElement("div");
    actions.className = "welcome-actions";
    const primary = document.createElement("button");
    primary.type = "button";
    primary.className = "welcome-primary";
    primary.textContent = "写一段 C++ 看看";
    primary.addEventListener("click", () => openFile("live"));
    const secondary = document.createElement("button");
    secondary.type = "button";
    secondary.className = "welcome-secondary";
    secondary.textContent = "先看冒泡排序";
    secondary.addEventListener("click", () => openFile("bubble"));
    actions.append(primary, secondary);
    doc.append(actions);

    const steps = document.createElement("ol");
    steps.className = "welcome-steps";
    for (const text of ["写一段 C++", "停手后画面按代码重算", "点播放，看它一步一步走"]) {
        const item = document.createElement("li");
        item.textContent = text;
        steps.append(item);
    }
    doc.append(steps);

    const how = document.createElement("section");
    how.className = "welcome-block";
    const howLabel = document.createElement("h2");
    howLabel.className = "welcome-label";
    howLabel.textContent = "图和快捷键";
    const touch = window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 860px)").matches;
    const graphNote = document.createElement("p");
    graphNote.textContent = touch
        ? "图算法：点上方「连线」，再依次点两个节点。双击孤立节点或边会删掉。"
        : "图算法：空白处点一下加节点，右键依次点两个节点连线。双击孤立节点或边会删掉。拖拽可以移动。";
    const playNote = document.createElement("p");
    playNote.textContent = "空格播放或暂停，左右方向键单步，R 重置。点行号左侧放断点。Ctrl+F 在编辑器里查找。";
    how.append(howLabel, graphNote, playNote);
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
    return treeEntries().filter((entry) => groupOf(files, entry.id) === groupId && matchesFileQuery(entry.name, state.fileQuery));
}

function groupTitle(groupId) {
    if (groupId === "top") return "顶部";
    if (groupId === "mine") return "我的文件";
    return GROUPS.find((group) => group.id === groupId)?.title
        || files.groups.find((group) => group.id === groupId)?.title
        || groupId;
}

function renderFileTree() {
    dom.fileTree.replaceChildren();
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
    const backup = document.createElement("button");
    backup.type = "button";
    backup.className = "sidebar-action";
    backup.textContent = "备份工作区";
    backup.title = "把所有自建文件、栏目和断点导出为 JSON";
    backup.addEventListener("click", () => {
        const blob = new Blob([exportWorkspaceJson(files)], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "algviz-workspace-backup.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1500);
        state.message = "已导出工作区备份 JSON。";
        api.markDirty();
    });
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "sidebar-action";
    restore.textContent = "恢复备份";
    restore.addEventListener("click", () => document.querySelector("#import-workspace")?.click());
    actions.append(create, addGroup, openLocal, backup, restore);
    const search = document.createElement("input");
    search.type = "search";
    search.className = "file-search";
    search.placeholder = "筛选算法或文件";
    search.value = state.fileQuery;
    search.setAttribute("aria-label", "筛选算法或文件");
    search.addEventListener("input", () => {
        state.fileQuery = search.value;
        const caret = search.selectionStart;
        renderFileTree();
        const next = dom.fileTree.querySelector(".file-search");
        next?.focus();
        if (caret != null) next?.setSelectionRange(caret, caret);
    });
    dom.fileTree.append(actions, search);
    dom.fileTree.append(renderFolder("top"));
    dom.fileTree.append(renderFolder("mine"));
    for (const group of GROUPS) dom.fileTree.append(renderFolder(group.id));
    for (const group of files.groups) dom.fileTree.append(renderFolder(group.id, true));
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
            api.markDirty();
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
        api.markDirty();
    });
    return button;
}

function beginNewGroup(actions) {
    if (dom.fileTree.querySelector(".group-draft")) return;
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
        api.markDirty();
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
                api.markDirty();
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
    api.persistEditor();
    const file = createUserFile(files);
    saveFileStore(files, localStorage);
    renderFileTree();
    renderWelcome();
    location.hash = `#/file/${file.id}`;
}

function renderTabs() {
    dom.tabs.replaceChildren();
    const tab = document.createElement("div");
    tab.className = "tab";
    const fileName = api.currentFileName();
    tab.textContent = fileName;
    dom.tabs.append(tab);
    dom.statusFile.textContent = state.algo ? fileName : "就绪";
    const activeId = state.userFileId || state.algo?.id || "";
    for (const button of dom.fileTree.querySelectorAll(".file")) {
        button.classList.toggle("is-active", button.dataset.file === activeId);
    }
}

Object.assign(api, {
    fileButton,
    openFile,
    renderWelcome,
    welcomeRow,
    treeEntries,
    entriesIn,
    groupTitle,
    renderFileTree,
    renderFolder,
    builtinRow,
    renameGroupButton,
    deleteGroupButton,
    beginNewGroup,
    userFileRow,
    createAndOpenFile,
    renderTabs,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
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

document.querySelector("#sidebar-toggle").addEventListener("click", () => {
    dom.sidebar.classList.toggle("is-open");
});
document.querySelector("#activity-files").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 860px)").matches) dom.sidebar.classList.toggle("is-open");
});

document.querySelector("#import-workspace")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
        const text = await file.text();
        const { addedFiles, addedGroups } = mergeWorkspaceJson(files, text);
        try { saveFileStore(files, localStorage); } catch { /* 忽略本地存储异常 */ }
        renderFileTree();
        renderWelcome();
        state.message = `已恢复备份：新增 ${addedFiles} 个文件、${addedGroups} 个栏目。`;
        api.markDirty();
    } catch (error) {
        state.message = error?.message || "备份文件读取失败。";
        api.markDirty();
    }
});
