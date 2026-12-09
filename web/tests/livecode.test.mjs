import assert from "node:assert/strict";
import test from "node:test";

import { applyArrayStep, applyGraphStep, createArrayVisual, createGraphVisual, settleArraySwap } from "../src/algorithms.js";
import { BFS_SOURCE, BUBBLE_SOURCE, LiveCodeError, runLiveCode } from "../src/fluxa-runner.js";

function sorted(values, ops) {
    const visual = createArrayVisual(values);
    for (const step of ops) applyArrayStep(visual, step);
    settleArraySwap(visual);
    return visual.display;
}

test("Fluxa 冒泡示例把 vector arr 排好", () => {
    const result = runLiveCode(BUBBLE_SOURCE);
    assert.equal(result.kind, "array");
    assert.deepEqual(sorted(result.values, result.ops), [1, 2, 3, 4, 5, 8]);
    assert.ok(result.ops.some((step) => step.type === "Swap"));
    assert.ok(result.ops.every((step) => step.codeLine >= 0));
});

test("把大于改成小于后，柱子会按相反方向交换", () => {
    const source = BUBBLE_SOURCE.replace("arr[i] > arr[i + 1]", "arr[i] < arr[i + 1]");
    const result = runLiveCode(source);
    assert.deepEqual(sorted(result.values, result.ops), [8, 5, 4, 3, 2, 1]);
});

test("广度优先示例用 vector 当队列，并按 visit 上色", () => {
    const result = runLiveCode(BFS_SOURCE);
    assert.equal(result.kind, "graph");
    assert.deepEqual(result.visits, [0, 1, 2, 3, 4, 5, 6]);
    const visual = createGraphVisual();
    for (const step of result.ops) applyGraphStep(visual, step, "live", false);
    assert.deepEqual(visual.visitOrder, [0, 1, 2, 3, 4, 5, 6]);
});

test("自定义函数可以参与 vector 的初始值", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int twice(int x) { return x * 2; }
int main() {
    vector<int> arr = {twice(2), twice(5)};
    return 0;
}`;
    const result = runLiveCode(source);
    assert.deepEqual(result.finalArr, [4, 10]);
});

test("语法错误带上行号", () => {
    assert.throws(
        () => runLiveCode("int main() { for (int i = 0 i < 3; ++i) {} }"),
        (error) => error instanceof LiveCodeError && error.line === 1 && /分号|semicolon|';'/.test(error.message),
    );
});

test("死循环会在步数上限处停下来", () => {
    assert.throws(
        () => runLiveCode("int main() { while (true) {} }"),
        (error) => error instanceof LiveCodeError && error.message.includes("死循环"),
    );
});
