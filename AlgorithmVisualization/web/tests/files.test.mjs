import assert from "node:assert/strict";
import test from "node:test";

import {
    createGroup,
    createUserFile,
    importSource,
    parseAlgvizHeader,
    deleteGroup,
    deleteUserFile,
    downloadFileName,
    emptyStore,
    groupOf,
    isBuiltinFileId,
    loadFileStore,
    moveFile,
    payloadForDownload,
    renameUserFile,
    saveFileStore,
    updateSource,
} from "../src/files.js";

function memory() {
    const data = new Map();
    return {
        getItem(key) { return data.has(key) ? data.get(key) : null; },
        setItem(key, value) { data.set(key, String(value)); },
    };
}

test("新建的文件能保存，刷新后还在", () => {
    const storage = memory();
    const store = emptyStore();
    const file = createUserFile(store, "int marker = 1;\n");
    updateSource(store, "live", "int live_marker = 2;\n");
    updateSource(store, file.id, "int marker = 9;\n");
    saveFileStore(store, storage);
    const loaded = loadFileStore(storage);
    assert.equal(loaded.live, "int live_marker = 2;\n");
    assert.equal(loaded.files.length, 1);
    assert.equal(loaded.files[0].id, file.id);
    assert.equal(loaded.files[0].source, "int marker = 9;\n");
});

test("内置文件不能删除或改名，用户文件可以", () => {
    const store = emptyStore();
    const file = createUserFile(store);
    assert.equal(isBuiltinFileId("live"), true);
    assert.equal(isBuiltinFileId("bfs"), true);
    assert.equal(deleteUserFile(store, "live").ok, false);
    assert.equal(deleteUserFile(store, "bfs").ok, false);
    assert.equal(renameUserFile(store, "live", "other.cpp").ok, false);
    assert.equal(renameUserFile(store, file.id, "bfs.cpp").ok, false);
    assert.equal(renameUserFile(store, file.id, "").ok, false);
    const renamed = renameUserFile(store, file.id, "my-sort");
    assert.equal(renamed.ok, true);
    assert.equal(file.name, "my-sort.cpp");
    assert.equal(deleteUserFile(store, file.id).ok, true);
    assert.equal(store.files.length, 0);
});

test("自建栏目可以收纳内置文件，删掉栏目后文件回到原来的地方", () => {
    const storage = memory();
    const store = emptyStore();
    const created = createGroup(store, "动态规划");
    assert.equal(created.ok, true);
    assert.equal(moveFile(store, "bfs", created.group.id).ok, true);
    assert.equal(moveFile(store, "live", created.group.id).ok, true);
    const file = createUserFile(store, "int dp = 1;\n");
    assert.equal(moveFile(store, file.id, created.group.id).ok, true);
    assert.equal(deleteUserFile(store, "bfs").ok, false);
    saveFileStore(store, storage);
    const loaded = loadFileStore(storage);
    assert.equal(groupOf(loaded, "bfs"), created.group.id);
    assert.equal(deleteGroup(loaded, "traverse").ok, false);
    assert.equal(deleteGroup(loaded, created.group.id).ok, true);
    assert.equal(groupOf(loaded, "bfs"), "traverse");
    assert.equal(groupOf(loaded, "live"), "top");
    assert.equal(groupOf(loaded, file.id), "mine");
    assert.equal(loaded.files[0].source, "int dp = 1;\n");
});

test("本地文件头能读出名字、栏目，并放进已保存的文件", () => {
    const source = `// @algviz name: 我的冒泡
// @algviz group: 动态规划
// @algviz draw: arr1
#include <bits/stdc++.h>
int main() { return 0; }
`;
    assert.equal(parseAlgvizHeader(source).draw, "arr1");
    const storage = memory();
    const store = emptyStore();
    const imported = importSource(store, source, "from-disk.cpp");
    assert.equal(imported.file.name.includes("我的冒泡"), true);
    assert.equal(imported.meta.group, "动态规划");
    saveFileStore(store, storage);
    const loaded = loadFileStore(storage);
    assert.equal(loaded.files.length, 1);
    assert.equal(loaded.files[0].source.includes("arr1"), true);
    assert.equal(loaded.groups.some((group) => group.title === "动态规划"), true);
});

test("下载内容就是编辑器里的源码", () => {
    const source = "int main(){return 0;}\n";
    assert.equal(payloadForDownload(source), source);
    assert.equal(downloadFileName("demo.cpp"), "demo.cpp");
    assert.equal(downloadFileName("demo"), "demo.cpp");
    assert.equal(downloadFileName(""), "live.cpp");
});
