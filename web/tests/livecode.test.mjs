import assert from "node:assert/strict";
import test from "node:test";

import { applyArrayStep, createArrayVisual, settleArraySwap } from "../src/algorithms.js";
import {
    BFS_SOURCE,
    BUBBLE_SOURCE,
    LiveCodeError,
    runLiveCode,
} from "../src/livecode.js";

function finish(values, ops) {
    const visual = createArrayVisual(values);
    for (const step of ops) applyArrayStep(visual, step);
    settleArraySwap(visual);
    return visual.display;
}

test("默认冒泡代码能把数组排好，并且每一步都有行号", () => {
    const result = runLiveCode(BUBBLE_SOURCE, { values: [3, 1, 2] });
    assert.deepEqual(finish([3, 1, 2], result.ops), [1, 2, 3]);
    assert.equal(result.kind, "array");
    assert.ok(result.ops.every((step) => step.codeLine >= 0));
    assert.ok(result.ops.some((step) => step.type === "Swap"));
});

test("把大于改成小于以后，排序方向会反过来", () => {
    const source = BUBBLE_SOURCE.replace("arr[i] > arr[i + 1]", "arr[i] < arr[i + 1]");
    const result = runLiveCode(source, { values: [1, 3, 2] });
    assert.deepEqual(finish([1, 3, 2], result.ops), [3, 2, 1]);
});

test("广度优先示例会按层访问节点", () => {
    const adj = new Map([[0, [1]], [1, [0, 2]], [2, [1]]]);
    const result = runLiveCode(BFS_SOURCE, {
        values: [],
        nodeIds: [0, 1, 2],
        adj,
        startId: 0,
    });
    assert.equal(result.kind, "graph");
    assert.deepEqual(result.ops.filter((step) => step.type === "VisitNode").map((step) => step.cur), [0, 1, 2]);
});

test("写错的代码会带上行号，而不是抛出页面崩溃", () => {
    assert.throws(
        () => runLiveCode("for (int i = 0 i < n; ++i) {}", { values: [1, 2] }),
        (error) => error instanceof LiveCodeError && error.line === 1 && error.message.includes("分号"),
    );
});

test("死循环会在步数上限处停下来", () => {
    assert.throws(
        () => runLiveCode("while (true) {}", { values: [1] }),
        (error) => error instanceof LiveCodeError && error.message.includes("死循环"),
    );
});
