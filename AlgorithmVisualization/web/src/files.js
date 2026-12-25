/**
 * 浏览器本地的文件树。
 * live.cpp、用户新建的 .cpp、自建栏目、文件被拖到哪个栏目、以及每个文件的断点都在这一份数据里。
 * 内置算法可以换栏目，不能删除。文件开头的 @algviz 注释用来在导入时起名和归类。
 */

import { CATALOG, GROUPS } from "./catalog.js";

export const STORAGE_KEY = "algviz.files.v1";

export const DEFAULT_USER_SOURCE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {4, 1, 3};
    return 0;
}
`;

const RESERVED = new Set(["live.cpp", ...CATALOG.map((algo) => `${algo.id}.cpp`)]);

export const BUILTIN_GROUPS = [
    { id: "top", title: "顶部" },
    { id: "mine", title: "我的文件" },
    ...GROUPS.map((group) => ({ id: group.id, title: group.title })),
];

export function emptyStore() {
    return { live: null, files: [], groups: [], placement: {}, breakpoints: {} };
}

export function isBuiltinFileId(id) {
    return id === "live" || !String(id || "").startsWith("u");
}

export function normalizeStore(data) {
    const store = emptyStore();
    if (!data || typeof data !== "object") return store;
    if (typeof data.live === "string") store.live = data.live;
    const files = Array.isArray(data.files) ? data.files : [];
    for (const item of files) {
        if (!item || typeof item.id !== "string" || !item.id.startsWith("u")) continue;
        if (typeof item.name !== "string" || typeof item.source !== "string") continue;
        store.files.push({ id: item.id, name: item.name, source: item.source });
    }
    const seen = new Set();
    for (const item of Array.isArray(data.groups) ? data.groups : []) {
        if (!item || typeof item.id !== "string" || !item.id.startsWith("g")) continue;
        if (typeof item.title !== "string") continue;
        const title = item.title.trim().replace(/\s+/g, " ").slice(0, 24);
        if (!title || seen.has(item.id)) continue;
        seen.add(item.id);
        store.groups.push({ id: item.id, title });
    }
    if (data.placement && typeof data.placement === "object") {
        for (const [id, groupId] of Object.entries(data.placement)) {
            if (typeof groupId === "string" && isKnownGroup(store, groupId)) store.placement[id] = groupId;
        }
    }
    if (data.breakpoints && typeof data.breakpoints === "object") {
        for (const [id, lines] of Object.entries(data.breakpoints)) {
            const list = breakpointList(lines);
            if (list.length) store.breakpoints[id] = list;
        }
    }
    return store;
}

export function homeGroup(fileId) {
    if (fileId === "live") return "top";
    if (String(fileId).startsWith("u")) return "mine";
    return CATALOG.find((algo) => algo.id === fileId)?.group || "mine";
}

export function isKnownGroup(store, groupId) {
    if (BUILTIN_GROUPS.some((group) => group.id === groupId)) return true;
    return store.groups.some((group) => group.id === groupId);
}

export function matchesFileQuery(name, query) {
    const text = String(query || "").trim().toLowerCase();
    if (!text) return true;
    return String(name || "").toLowerCase().includes(text);
}

export function groupOf(store, fileId) {
    const placed = store.placement?.[fileId];
    if (placed && isKnownGroup(store, placed)) return placed;
    return homeGroup(fileId);
}

export function loadFileStore(storage) {
    try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return emptyStore();
        return normalizeStore(JSON.parse(raw));
    } catch {
        return emptyStore();
    }
}

export function saveFileStore(store, storage) {
    storage.setItem(STORAGE_KEY, JSON.stringify({
        live: store.live,
        files: store.files.map((file) => ({ id: file.id, name: file.name, source: file.source })),
        groups: store.groups.map((group) => ({ id: group.id, title: group.title })),
        placement: { ...store.placement },
        breakpoints: store.breakpoints || {},
    }));
}

export function createUserFile(store, source = DEFAULT_USER_SOURCE) {
    const next = store.files.reduce((max, file) => Math.max(max, Number(file.id.slice(1)) || 0), 0) + 1;
    const used = new Set(store.files.map((file) => file.name));
    let name = "untitled.cpp";
    let index = 2;
    while (used.has(name) || RESERVED.has(name)) {
        name = `untitled${index}.cpp`;
        index += 1;
    }
    const file = { id: `u${next}`, name, source };
    store.files.push(file);
    return file;
}

export function renameUserFile(store, id, rawName) {
    if (isBuiltinFileId(id)) return { ok: false, reason: "内置文件不能改名。" };
    const file = store.files.find((item) => item.id === id);
    if (!file) return { ok: false, reason: "找不到这个文件。" };
    let name = String(rawName || "").trim().replace(/[^\w.\-\u4e00-\u9fff]/g, "");
    if (!name) return { ok: false, reason: "文件名不能是空的。" };
    if (!name.endsWith(".cpp")) name += ".cpp";
    if (RESERVED.has(name)) return { ok: false, reason: "这个名字留给内置文件。" };
    if (store.files.some((item) => item.id !== id && item.name === name)) {
        return { ok: false, reason: "已经有同名文件。" };
    }
    file.name = name;
    return { ok: true, file };
}

export function deleteUserFile(store, id) {
    if (isBuiltinFileId(id)) return { ok: false, reason: "内置文件不能删除。" };
    const next = store.files.filter((file) => file.id !== id);
    if (next.length === store.files.length) return { ok: false, reason: "找不到这个文件。" };
    store.files = next;
    delete store.placement[id];
    delete store.breakpoints[id];
    return { ok: true };
}

function cleanTitle(rawTitle) {
    return String(rawTitle || "").trim().replace(/\s+/g, " ").slice(0, 24);
}

function titleTaken(store, title, exceptId = "") {
    const reserved = new Set(BUILTIN_GROUPS.map((group) => group.title));
    if (reserved.has(title)) return true;
    return store.groups.some((group) => group.id !== exceptId && group.title === title);
}

export function createGroup(store, rawTitle) {
    const title = cleanTitle(rawTitle);
    if (!title) return { ok: false, reason: "栏目名不能是空的。" };
    if (titleTaken(store, title)) return { ok: false, reason: "已经有这个栏目。" };
    const next = store.groups.reduce((max, group) => Math.max(max, Number(group.id.slice(1)) || 0), 0) + 1;
    const group = { id: `g${next}`, title };
    store.groups.push(group);
    return { ok: true, group };
}

export function renameGroup(store, id, rawTitle) {
    const group = store.groups.find((item) => item.id === id);
    if (!group) return { ok: false, reason: "内置栏目不能改名。" };
    const title = cleanTitle(rawTitle);
    if (!title) return { ok: false, reason: "栏目名不能是空的。" };
    if (titleTaken(store, title, id)) return { ok: false, reason: "已经有这个栏目。" };
    group.title = title;
    return { ok: true, group };
}

export function deleteGroup(store, id) {
    const group = store.groups.find((item) => item.id === id);
    if (!group) return { ok: false, reason: "内置栏目不能删除。" };
    store.groups = store.groups.filter((item) => item.id !== id);
    for (const key of Object.keys(store.placement)) {
        if (store.placement[key] === id) delete store.placement[key];
    }
    return { ok: true };
}

export function moveFile(store, fileId, groupId) {
    const knownFile = fileId === "live"
        || CATALOG.some((algo) => algo.id === fileId)
        || store.files.some((file) => file.id === fileId);
    if (!knownFile) return { ok: false, reason: "找不到这个文件。" };
    if (!isKnownGroup(store, groupId)) return { ok: false, reason: "找不到这个栏目。" };
    if (groupId === homeGroup(fileId)) delete store.placement[fileId];
    else store.placement[fileId] = groupId;
    return { ok: true, groupId: groupOf(store, fileId) };
}

export function updateSource(store, id, source) {
    if (id === "live") {
        store.live = source;
        return true;
    }
    const file = store.files.find((item) => item.id === id);
    if (!file) return false;
    file.source = source;
    return true;
}

export function parseAlgvizHeader(source) {
    const meta = {};
    const pattern = /^\s*\/\/\s*@algviz\s+(name|group|draw)\s*:\s*(.+?)\s*$/gm;
    for (const match of String(source || "").matchAll(pattern)) {
        meta[match[1]] = match[2].trim();
    }
    return meta;
}

// 头上的 // @algviz name / group / draw 仍是合法 C++ 注释，导入时才解释。
export function importSource(store, source, fallbackName = "") {
    const meta = parseAlgvizHeader(source);
    const file = createUserFile(store, source);
    const preferred = meta.name || fallbackName;
    if (preferred) renameUserFile(store, file.id, preferred);
    let groupId = "";
    if (meta.group) {
        const builtin = BUILTIN_GROUPS.find((group) => group.title === meta.group);
        const custom = store.groups.find((group) => group.title === meta.group);
        if (builtin) groupId = builtin.id;
        else if (custom) groupId = custom.id;
        else {
            const created = createGroup(store, meta.group);
            if (created.ok) groupId = created.group.id;
        }
        if (groupId) moveFile(store, file.id, groupId);
    }
    return { file, meta, groupId };
}

function breakpointList(value) {
    if (!Array.isArray(value)) return [];
    return [...new Set(value.map((line) => Number(line)).filter((line) => Number.isInteger(line) && line > 0))].sort((left, right) => left - right);
}

export function downloadFileName(name) {
    const cleaned = String(name || "live.cpp").replace(/[^\w.\-]/g, "") || "live.cpp";
    return cleaned.endsWith(".cpp") ? cleaned : `${cleaned}.cpp`;
}

export function payloadForDownload(source) {
    return String(source ?? "");
}

export function exportWorkspaceJson(store) {
    return JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        live: store.live ?? null,
        files: store.files || [],
        groups: store.groups || [],
        placement: store.placement || {},
        breakpoints: store.breakpoints || {},
    }, null, 2);
}

export function mergeWorkspaceJson(store, rawText) {
    let parsed;
    try {
        parsed = JSON.parse(String(rawText || ""));
    } catch {
        throw new Error("备份文件不是合法的 JSON 格式。");
    }
    const incoming = normalizeStore(parsed);
    let addedFiles = 0;
    let addedGroups = 0;
    const existingGroupIds = new Set(store.groups.map((g) => g.id));
    for (const group of incoming.groups) {
        if (existingGroupIds.has(group.id)) continue;
        store.groups.push({ id: group.id, title: group.title });
        existingGroupIds.add(group.id);
        addedGroups += 1;
    }
    const existingFileIds = new Set(store.files.map((f) => f.id));
    const existingNames = new Set(store.files.map((f) => f.name));
    for (const file of incoming.files) {
        if (existingFileIds.has(file.id)) {
            const target = store.files.find((f) => f.id === file.id);
            if (target) target.source = file.source;
            continue;
        }
        let name = file.name;
        if (existingNames.has(name)) {
            const base = name.replace(/\.cpp$/i, "");
            name = `${base}-恢复.cpp`;
        }
        store.files.push({ id: file.id, name, source: file.source });
        existingFileIds.add(file.id);
        existingNames.add(name);
        addedFiles += 1;
    }
    for (const [id, groupId] of Object.entries(incoming.placement)) {
        if (isKnownGroup(store, groupId)) store.placement[id] = groupId;
    }
    for (const [id, lines] of Object.entries(incoming.breakpoints)) {
        if (lines.length) store.breakpoints[id] = lines;
    }
    if (typeof incoming.live === "string" && !store.live) {
        store.live = incoming.live;
    }
    return { addedFiles, addedGroups };
}
