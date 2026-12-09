import { CATALOG } from "./catalog.js";

export const STORAGE_KEY = "algviz.files.v1";

export const DEFAULT_USER_SOURCE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {4, 1, 3};
    return 0;
}
`;

const RESERVED = new Set(["live.cpp", ...CATALOG.map((algo) => `${algo.id}.cpp`)]);

export function emptyStore() {
    return { live: null, files: [] };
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
    return store;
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
    let name = String(rawName || "").trim().replace(/[^\w.\-]/g, "");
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
    return { ok: true };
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

export function downloadFileName(name) {
    const cleaned = String(name || "live.cpp").replace(/[^\w.\-]/g, "") || "live.cpp";
    return cleaned.endsWith(".cpp") ? cleaned : `${cleaned}.cpp`;
}

export function payloadForDownload(source) {
    return String(source ?? "");
}
