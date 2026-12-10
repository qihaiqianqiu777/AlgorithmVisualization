import assert from "node:assert/strict";
import test from "node:test";

import {
    BREAK_CLEAR,
    advanceHit,
    conditionEdge,
    conditionMatches,
    considerBreakpoint,
    cursorAfter,
    evaluateExpression,
} from "../src/breakpoints.js";
import { matchesFileQuery } from "../src/files.js";
import { parseIntList } from "../src/model.js";
import { braceIssue, canvasMode, previewTable, runLiveCode } from "../src/fluxa-runner.js";
import { decodeSource, encodeSource, parseRoute, shareHash, sourceStamp } from "../src/share.js";

const lineTen = new Set([10]);

test("同一行的下一步断点不会被吞掉", () => {
    const first = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(first.stop, true);
    assert.equal(first.breakArmed, 5);
    const continued = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 6,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(continued.stop, true);
    assert.match(continued.message, /第 10 行/);
});

test("拖回断点之前再播放，断点还会停", () => {
    const hit = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    const skipped = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: hit.breakArmed,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(skipped.stop, false);
    const afterSeek = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(afterSeek.stop, true);
});

test("重置后同一个断点还会停", () => {
    const hit = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(hit.stop, true);
    const afterReset = considerBreakpoint({
        live: true,
        breakpoints: lineTen,
        breakArmed: BREAK_CLEAR,
        stepIndex: 5,
        codeLine: 9,
        conditionHit: false,
    });
    assert.equal(afterReset.stop, true);
});

test("条件断点认变量和数组，并且只在变成成立时停一次", () => {
    const vars = { locals: [{ name: "i", value: "5" }, { name: "arr", value: "[1, 2, 12]" }], globals: [] };
    assert.equal(conditionMatches("i == 5", vars), true);
    assert.equal(conditionMatches("arr[2] > 10", vars), true);
    assert.equal(conditionMatches("i == 4", vars), false);
    assert.equal(conditionEdge("i == 5", false, vars), true);
    assert.equal(conditionEdge("i == 5", true, vars), false);
});

test("步过跳过更深层，步出回到调用者", () => {
    const ops = [
        { stack: ["main"] },
        { stack: ["main", "sort"] },
        { stack: ["main", "sort"] },
        { stack: ["main"] },
        { stack: ["main"] },
    ];
    assert.equal(cursorAfter(ops, 1, "over"), 3);
    assert.equal(cursorAfter(ops, 2, "out"), 3);
    assert.equal(cursorAfter(ops, 1, "into"), 2);
    assert.equal(cursorAfter(ops, 0, "over"), 1);
});

test("内置页不沿用实时编辑留下的表格模式", () => {
    assert.equal(canvasMode({ algoId: "bubble", algoKind: "array", liveKind: "table" }), "array");
    assert.equal(canvasMode({ algoId: "live", algoKind: "array", liveKind: "table" }), "table");
    assert.equal(canvasMode({ algoId: "bfs", algoKind: "graph", liveKind: "array" }), "graph");
});

test("第 0 步的二维表先画出同样大小的空表", () => {
    const table = previewTable([
        { table: { name: "dp", rows: [[], [], []], focus: [] } },
        { table: { name: "dp", rows: [[1, 1], [1, 2]], focus: [[1, 1]] } },
    ], "dp");
    assert.equal(table.name, "dp");
    assert.deepEqual(table.rows, [[0, 0], [0, 0]]);
    assert.deepEqual(table.focus, []);
    assert.equal(previewTable([]), null);
});

test("第几次成立才停，只记录时不停", () => {
    const first = advanceHit({ counter: 0, threshold: 2, logOnly: false, armed: BREAK_CLEAR, stepIndex: 3 });
    assert.equal(first.stop, false);
    assert.equal(first.counter, 1);
    const second = advanceHit({ counter: first.counter, threshold: 2, logOnly: false, armed: BREAK_CLEAR, stepIndex: 4 });
    assert.equal(second.stop, true);
    const logged = advanceHit({ counter: 0, threshold: 1, logOnly: true, armed: BREAK_CLEAR, stepIndex: 1 });
    assert.equal(logged.stop, false);
    assert.equal(logged.log, true);
});

test("监视表达式和自定义数组、文件筛选", () => {
    const value = evaluateExpression("arr[0]", { locals: [{ name: "arr", value: "[8, 1]" }], globals: [] });
    assert.equal(value.ok, true);
    assert.equal(value.value, 8);
    assert.deepEqual(parseIntList("5, 1, 4"), [5, 1, 4]);
    assert.equal(parseIntList("a, 1"), null);
    assert.equal(matchesFileQuery("bubble.cpp", "Bub"), true);
    assert.equal(matchesFileQuery("bfs.cpp", "sort"), false);
});

test("少写左大括号时，错误指到多出来的右大括号，合法冒泡仍有步骤", () => {
    const broken = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {5, 1, 4, 2, 8, 3};
    int n = (int)arr.size();
    for (int d = n - 1; d > 0; --d)
        for (int i = 0; i < d; ++i) {
            if (arr[i] > arr[i + 1]) {
                swap(arr[i], arr[i + 1]);
            }
        }
    }
    return 0;
}
`;
    const issue = braceIssue(broken);
    assert.equal(issue.line, 13);
    assert.match(issue.message, /右大括号/);
    assert.throws(() => runLiveCode(broken), (error) => error.line === 13 && /右大括号/.test(error.message));
    const fixed = broken.replace("for (int d = n - 1; d > 0; --d)\n", "for (int d = n - 1; d > 0; --d) {\n");
    const result = runLiveCode(fixed);
    assert.ok(result.ops.length > 0);
    assert.deepEqual(result.values, [5, 1, 4, 2, 8, 3]);
});

test("分享链接能还原源码", () => {
    const source = "int main() {\n    vector<int> arr = {1, 2};\n    return 0;\n}\n";
    const hash = shareHash(source);
    const route = parseRoute(hash);
    assert.equal(route.path, "live");
    assert.equal(decodeSource(route.code), source);
    const withBreaks = parseRoute(shareHash(source, [10, 4, 10]));
    assert.deepEqual(withBreaks.breakpoints, [4, 10]);
    assert.equal(decodeSource(withBreaks.code), source);
    assert.equal(decodeSource(encodeSource("中文")), "中文");
    assert.notEqual(sourceStamp(source), sourceStamp(`${source}\n`));
});
