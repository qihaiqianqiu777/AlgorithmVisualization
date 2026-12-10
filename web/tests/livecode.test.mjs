import assert from "node:assert/strict";
import test from "node:test";

import { applyArrayStep, applyGraphStep, createArrayVisual, createGraphVisual, settleArraySwap } from "../src/algorithms.js";
import { compactGraph } from "../src/model.js";
import {
    BFS_SOURCE,
    BUBBLE_SOURCE,
    LiveCodeError,
    QUEUE_BFS_SOURCE,
    STACK_DFS_SOURCE,
    drawSpecFromSource,
    layoutGraph,
    prepareFluxaSource,
    runLiveCode,
    syncGraphSource,
    userLine,
} from "../src/fluxa-runner.js";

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

test("queue 广度优先会访问全部节点，并且行号还在用户代码里", () => {
    const prepared = prepareFluxaSource(QUEUE_BFS_SOURCE);
    assert.ok(prepared.offset > 0);
    assert.equal(prepared.source.includes("queue<int>"), false);
    assert.equal(userLine(prepared.insertAt + prepared.offset + 2, prepared.insertAt, prepared.offset), 4);
    const result = runLiveCode(QUEUE_BFS_SOURCE);
    assert.equal(result.kind, "graph");
    assert.deepEqual(result.visits, [0, 1, 2, 3, 4, 5, 6]);
    const userLines = QUEUE_BFS_SOURCE.split("\n").length;
    assert.ok(result.ops.every((step) => step.codeLine >= 0 && step.codeLine < userLines));
    const queued = result.ops.filter((step) => step.structures.some((item) => item.kind === "queue" && item.values.length));
    assert.ok(queued.length > 0);
    assert.equal(queued[0].structures[0].values[0] !== undefined, true);
    assert.ok(result.ops.some((step) => step.vars.locals.length > 0));
});

test("stack 深度优先会走出一条路径，栈顶在数组末尾", () => {
    const result = runLiveCode(STACK_DFS_SOURCE);
    assert.deepEqual(result.visits, [0, 2, 6, 5, 1, 4, 3]);
    const stacked = result.ops.find((step) => step.structures.some((item) => item.kind === "stack" && item.values.length > 1));
    assert.ok(stacked);
    const stack = stacked.structures.find((item) => item.kind === "stack");
    assert.equal(stack.values.at(-1) !== undefined, true);
});

test("用了 queue 的语法错误仍按用户看到的行号报", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    queue<int> q
    return 0;
}
`;
    assert.throws(
        () => runLiveCode(source),
        (error) => error instanceof LiveCodeError && error.line === 4,
    );
});

test("冒泡每一步都带变量快照", () => {
    const result = runLiveCode(BUBBLE_SOURCE);
    assert.ok(result.initialVars);
    assert.ok(result.ops.some((step) => step.vars.locals.some((item) => item.name === "i")));
});

test("画布上的边可以写回 addEdge", () => {
    const graph = layoutGraph(graphSpec(BFS_SOURCE));
    graph.edges.push({ from: 0, to: 3, weight: 1 });
    const synced = syncGraphSource(BFS_SOURCE, graph);
    assert.equal(synced.ok, true);
    assert.ok(synced.source.includes("addEdge(adj, 0, 3);"));
    const removed = layoutGraph(graphSpec(BFS_SOURCE));
    removed.nodes = removed.nodes.filter((node) => node.id !== 6);
    removed.edges = removed.edges.filter((edge) => edge.from !== 6 && edge.to !== 6);
    compactGraph(removed);
    const shrunk = syncGraphSource(BFS_SOURCE, removed);
    assert.equal(shrunk.ok, true);
    assert.match(shrunk.source, /adj\(6\)/);
    assert.equal(shrunk.source.includes("addEdge(adj, 2, 6)"), false);
});

function graphSpec(source) {
    return {
        count: 7,
        startId: 0,
        edges: [...source.matchAll(/addEdge\s*\(\s*adj\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)].map((match) => ({
            from: Number(match[1]),
            to: Number(match[2]),
            weight: 1,
        })),
    };
}

test("vector<int> 不看变量名，arr1 也会画成柱子", () => {
    const source = BUBBLE_SOURCE.replaceAll("arr", "arr1");
    const spec = drawSpecFromSource(source);
    assert.equal(spec.name, "arr1");
    assert.deepEqual(spec.values, [5, 1, 4, 2, 8, 3]);
    const result = runLiveCode(source);
    assert.equal(result.drawName, "arr1");
    assert.deepEqual(sorted(result.values, result.ops), [1, 2, 3, 4, 5, 8]);
});

test("一维动态规划用 best 这个名字，结果仍是最少硬币数", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<int> best(6);
    vector<int> coins = {1, 3, 4};
    for (int amount = 1; amount <= 5; ++amount) {
        best[amount] = 100;
        for (int coin : coins) {
            if (amount >= coin && best[amount - coin] + 1 < best[amount]) {
                best[amount] = best[amount - coin] + 1;
            }
        }
    }
    return 0;
}`;
    const result = runLiveCode(source);
    assert.equal(result.kind, "array");
    assert.equal(result.drawName, "best");
    const visual = createArrayVisual([]);
    for (const step of result.ops) applyArrayStep(visual, step);
    settleArraySwap(visual);
    assert.deepEqual(visual.display, [0, 1, 2, 1, 1, 2]);
    assert.ok(result.ops.some((step) => step.structures.some((item) => item.name === "coins")));
});

test("二维动态规划表能算出格子，并标出正在读写的位置", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<vector<int>> dp(4);
    for (int i = 0; i < 4; ++i) dp[i] = vector<int>(5);
    for (int i = 0; i < 4; ++i) dp[i][0] = 1;
    for (int j = 0; j < 5; ++j) dp[0][j] = 1;
    for (int i = 1; i < 4; ++i) {
        for (int j = 1; j < 5; ++j) {
            dp[i][j] = dp[i - 1][j] + dp[i][j - 1];
        }
    }
    return 0;
}`;
    const result = runLiveCode(source);
    assert.equal(result.kind, "table");
    const table = [...result.ops].reverse().find((step) => step.table);
    assert.deepEqual(table.table.rows, [
        [1, 1, 1, 1, 1],
        [1, 2, 3, 4, 5],
        [1, 3, 6, 10, 15],
        [1, 4, 10, 20, 35],
    ]);
    assert.ok(result.ops.some((step) => step.table?.focus?.length));
});

test("12×12 的二维表一次跑完，并且格子会一步一步写出来", () => {
    const n = 12;
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<vector<int>> dp(${n});
    for (int i = 0; i < ${n}; ++i) dp[i] = vector<int>(${n});
    for (int i = 0; i < ${n}; ++i) dp[i][0] = 1;
    for (int j = 0; j < ${n}; ++j) dp[0][j] = 1;
    for (int i = 1; i < ${n}; ++i)
        for (int j = 1; j < ${n}; ++j)
            dp[i][j] = dp[i - 1][j] + dp[i][j - 1];
    return 0;
}`;
    const started = performance.now();
    const result = runLiveCode(source);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 2000, `生成用了 ${elapsed.toFixed(0)} 毫秒`);
    const tables = result.ops.filter((step) => step.table);
    assert.ok(tables.length > 100);
    assert.equal(tables.at(-1).table.rows[n - 1][n - 1], 705432);
});

test("queue 和 stack 认的是类型，不认变量名", () => {
    const queueSource = `#include <bits/stdc++.h>
using namespace std;
int main() {
    queue<int> todo;
    todo.push(4);
    todo.push(7);
    int x = todo.front();
    todo.pop();
    return x;
}`;
    const stackSource = `#include <bits/stdc++.h>
using namespace std;
int main() {
    stack<int> path;
    path.push(2);
    path.push(9);
    int top = path.top();
    path.pop();
    return top;
}`;
    assert.ok(runLiveCode(queueSource).ops.some((step) => step.structures.some((item) => item.kind === "queue" && item.name === "todo" && item.values.join() === "4,7")));
    assert.ok(runLiveCode(stackSource).ops.some((step) => step.structures.some((item) => item.kind === "stack" && item.name === "path" && item.values.join() === "2,9")));
});

test("缺分号的波浪线落到少写分号的那一行", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<int> arr1 = {5, 1, 4, 2, 8, 3}
    return 0;
}`;
    assert.throws(
        () => runLiveCode(source),
        (error) => error instanceof LiveCodeError && error.line === 4,
    );
});

test("下一行是别的声明时，缺分号仍标在少写分号的那一行", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr1 = {5, 1, 4, 2, 8, 3}
    int n = (int)arr1.size();
    return n;
}`;
    assert.throws(
        () => runLiveCode(source),
        (error) => error instanceof LiveCodeError && error.line === 5 && error.message.includes("分号"),
    );
});

test("bool 数组写成 true 的节点会标成已访问，不调用 visit", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}
void bfs(vector<vector<int>>& adj, bool seen[], int start) {
    vector<int> q;
    q.push_back(start);
    seen[start] = true;
    int head = 0;
    while (head < (int)q.size()) {
        int current = q[head];
        ++head;
        for (int neighbor : adj[current]) {
            if (!seen[neighbor]) {
                seen[neighbor] = true;
                q.push_back(neighbor);
            }
        }
    }
}
int main() {
    vector<vector<int>> adj(4);
    bool seen[4];
    addEdge(adj, 0, 1);
    addEdge(adj, 0, 2);
    addEdge(adj, 1, 3);
    bfs(adj, seen, 0);
    return 0;
}`;
    const result = runLiveCode(source);
    assert.equal(result.kind, "graph");
    assert.deepEqual(result.visits, [0, 1, 2, 3]);
    const visual = createGraphVisual();
    let matched = false;
    for (const step of result.ops) {
        applyGraphStep(visual, step, "live", false);
        const seen = [...step.vars.locals, ...step.vars.globals].find((item) => item.name === "seen");
        if (!seen || seen.value.replaceAll(" ", "") !== "[true,true,true,false]") continue;
        matched = true;
        assert.equal(visual.nodeState.get(0), "visited");
        assert.equal(visual.nodeState.get(1), "visited");
        assert.equal(visual.nodeState.get(2), "visited");
        assert.notEqual(visual.nodeState.get(3), "visited");
        break;
    }
    assert.equal(matched, true);
});

test("多个 vector<int> 都会被认出来", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<int> arr1 = {3, 1};
    vector<int> extra = {9, 8};
    if (arr1[0] > arr1[1]) swap(arr1[0], arr1[1]);
    return 0;
}`;
    const spec = drawSpecFromSource(source);
    assert.deepEqual(spec.names, ["arr1", "extra"]);
    assert.equal(spec.name, "arr1");
    const result = runLiveCode(source);
    assert.ok(result.ops.some((step) => step.structures.some((item) => item.kind === "vector" && item.name === "extra")));
});

test("死循环会在步数上限处停下来", () => {
    assert.throws(
        () => runLiveCode("int main() { while (true) {} }"),
        (error) => error instanceof LiveCodeError && error.message.includes("死循环"),
    );
});
