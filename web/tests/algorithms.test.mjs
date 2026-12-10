import assert from "node:assert/strict";
import test from "node:test";

import {
    BFS_CODE,
    BINARY_CODE,
    BUBBLE_CODE,
    DFS_CODE,
    DIJKSTRA_CODE,
    INSERTION_CODE,
    KRUSKAL_CODE,
    PRIM_CODE,
    SELECTION_CODE,
    TOPO_CODE,
    WINDOW_CODE,
    applyArrayStep,
    applyGraphStep,
    createArrayVisual,
    createGraphVisual,
    edgeId,
    runBfs,
    runBinary,
    runBubble,
    runDfs,
    runDijkstra,
    runInsertion,
    runKruskal,
    runPrim,
    runSelection,
    runTopo,
    runWindow,
    settleArraySwap,
} from "../src/algorithms.js";
import { CATALOG } from "../src/catalog.js";
import { graphFromSample, toAlgoGraph } from "../src/model.js";

function playGraph(algoId, graph, ops, directed = false) {
    const visual = createGraphVisual();
    for (const step of ops) applyGraphStep(visual, step, algoId, directed);
    return visual;
}

function finishArray(values, ops) {
    const visual = createArrayVisual(values);
    for (const step of ops) applyArrayStep(visual, step);
    settleArraySwap(visual);
    return visual;
}

function assertCodeLines(ops, lines) {
    for (const step of ops) {
        assert.ok(step.codeLine === -1 || (step.codeLine >= 0 && step.codeLine < lines.length), `行号 ${step.codeLine} 超出伪代码`);
    }
}

function undirected(nodeCount, edges) {
    const adj = new Map();
    for (let id = 0; id < nodeCount; id += 1) adj.set(id, []);
    const stored = [];
    for (const [from, to, weight = 1] of edges) {
        adj.get(from).push({ to, weight });
        adj.get(to).push({ to: from, weight });
        stored.push({ from, to, weight });
    }
    return {
        nodes: Array.from({ length: nodeCount }, (_, id) => ({ id })),
        adj,
        edges: stored,
        directed: false,
        startId: null,
    };
}

test("目录里的每个算法都能在示例数据上跑完，并且行号有效", () => {
    const codes = {
        bfs: BFS_CODE,
        dfs: DFS_CODE,
        dijkstra: DIJKSTRA_CODE,
        prim: PRIM_CODE,
        kruskal: KRUSKAL_CODE,
        topo: TOPO_CODE,
        bubble: BUBBLE_CODE,
        selection: SELECTION_CODE,
        insertion: INSERTION_CODE,
        binary: BINARY_CODE,
        window: WINDOW_CODE,
    };
    for (const algo of CATALOG) {
        let ops = [];
        if (algo.kind === "graph") {
            ops = algo.run(toAlgoGraph(graphFromSample(algo.sample, {
                directed: algo.directed,
                weighted: algo.weighted,
            })));
        } else if (algo.family === "binary") {
            ops = algo.run([1, 3, 5, 7, 9, 11], 7);
        } else if (algo.family === "window") {
            ops = algo.run([1, 2, 3, 4, 5], 3);
        } else {
            ops = algo.run([4, 1, 3, 2]);
        }
        assert.ok(ops.length > 0, algo.id);
        assertCodeLines(ops, codes[algo.id]);
    }
});

test("广度优先按层访问", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "bfs").sample));
    const ops = runBfs(graph);
    const visual = playGraph("bfs", graph, ops);
    assert.deepEqual(visual.visitOrder, [0, 1, 2, 3, 4, 5, 6]);
});

test("广度优先写入 visited 时就把节点标成已访问", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "bfs").sample));
    const ops = runBfs(graph);
    const firstNeighbor = ops.find((step) => step.type === "VisitNode" && step.cur === 1);
    assert.equal(firstNeighbor.codeLine, 7);
    const visual = createGraphVisual();
    for (const step of ops) {
        applyGraphStep(visual, step, "bfs", false);
        if (step === firstNeighbor) break;
    }
    assert.equal(visual.nodeState.get(0), "visited");
    assert.equal(visual.nodeState.get(1), "visited");
    assert.notEqual(visual.nodeState.get(3), "visited");
});

test("深度优先先走一条分叉到底", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "dfs").sample));
    const ops = runDfs(graph);
    const visual = playGraph("dfs", graph, ops);
    assert.deepEqual(visual.visitOrder, [0, 1, 3, 4, 2, 5, 6]);
});

test("迪杰斯特拉得到最短距离，并忽略过期的堆元素", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "dijkstra").sample, { weighted: true }));
    const ops = runDijkstra(graph);
    const visual = playGraph("dijkstra", graph, ops);
    assert.deepEqual(visual.visitOrder, [0, 1, 2, 3, 4]);
    assert.equal(visual.distance.get(0), 0);
    assert.equal(visual.distance.get(1), 2);
    assert.equal(visual.distance.get(2), 4);
    assert.equal(visual.distance.get(3), 4);
    assert.equal(visual.distance.get(4), 7);

    const tricky = undirected(3, [[0, 2, 4], [0, 1, 1], [1, 2, 1]]);
    const trickyVisual = playGraph("dijkstra", tricky, runDijkstra(tricky));
    assert.equal(trickyVisual.distance.get(2), 2);
    assert.deepEqual(trickyVisual.visitOrder, [0, 1, 2]);
});

test("普里姆和克鲁斯卡尔选出同一棵最小生成树", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "prim").sample, { weighted: true }));
    for (const algoId of ["prim", "kruskal"]) {
        const run = algoId === "prim" ? runPrim : runKruskal;
        const visual = playGraph(algoId, graph, run(graph));
        let sum = 0;
        let count = 0;
        for (const edge of graph.edges) {
            if (visual.accepted.has(edgeId(edge.from, edge.to, false))) {
                sum += edge.weight;
                count += 1;
            }
        }
        assert.equal(count, 4, algoId);
        assert.equal(sum, 8, algoId);
    }
});

test("拓扑排序给出合法顺序，有环时会停下来", () => {
    const graph = toAlgoGraph(graphFromSample(CATALOG.find((item) => item.id === "topo").sample, { directed: true }));
    const visual = playGraph("topo", graph, runTopo(graph), true);
    assert.deepEqual(visual.visitOrder, [0, 1, 2, 3, 4, 5]);
    assert.equal(visual.cycle, false);

    const cyclic = {
        nodes: [{ id: 0 }, { id: 1 }],
        adj: new Map([[0, [{ to: 1, weight: 1 }]], [1, [{ to: 0, weight: 1 }]]]),
        edges: [{ from: 0, to: 1, weight: 1 }, { from: 1, to: 0, weight: 1 }],
        directed: true,
        startId: null,
    };
    const stuck = playGraph("topo", cyclic, runTopo(cyclic), true);
    assert.deepEqual(stuck.visitOrder, []);
    assert.equal(stuck.cycle, true);
});

test("三种排序都会把数组排好", () => {
    const values = [5, 1, 4, 2, 8, 3];
    for (const run of [runBubble, runSelection, runInsertion]) {
        const visual = finishArray(values, run(values));
        assert.deepEqual(visual.display, [1, 2, 3, 4, 5, 8]);
    }
    const sorted = finishArray([1, 2, 3, 4], runBubble([1, 2, 3, 4]));
    assert.deepEqual(sorted.display, [1, 2, 3, 4]);
    assert.equal(sorted.swaps, 0);
});

test("二分查找能找到目标，也知道找不到", () => {
    const values = [1, 3, 5, 7, 9, 11];
    const found = finishArray(values, runBinary(values, 7));
    assert.equal(found.found, 3);
    assert.ok(found.sorted.has(3));
    const missing = finishArray(values, runBinary(values, 4));
    assert.equal(missing.found, null);
    assert.equal(missing.sorted.size, 0);
});

test("空数据、单个元素和不连通的图也会生成带行号的步骤", () => {
    const emptyGraph = { nodes: [], adj: new Map(), edges: [], directed: false, startId: null };
    for (const run of [runBfs, runDfs, runDijkstra, runPrim, runKruskal, runTopo]) {
        const ops = run(emptyGraph);
        assert.equal(ops.length, 1);
        assert.equal(ops[0].role, "empty");
        assert.equal(ops[0].codeLine, 0);
    }
    for (const run of [runBubble, runSelection, runInsertion]) {
        const ops = run([]);
        assert.equal(ops[0].role, "empty");
        assert.ok(ops.every((step) => step.codeLine >= 0));
        const single = run([7]);
        assert.equal(single[0].type, "Done");
        assert.ok(single[0].codeLine >= 0);
    }
    assert.equal(runWindow([], 3)[0].role, "empty");
    const missing = runBinary([], 1);
    assert.equal(missing.at(-1).codeLine, 13);

    const disconnected = {
        nodes: [{ id: 0 }, { id: 1 }],
        adj: new Map([[0, []], [1, []]]),
        edges: [],
        directed: false,
        startId: null,
    };
    const partial = runBfs(disconnected);
    assert.equal(partial.at(-1).role, "partial");
    assert.equal(partial.at(-1).leftOut, 1);
    const forest = runKruskal(disconnected);
    assert.equal(forest.at(-1).role, "forest");
});

test("滑动窗口找出和最大的一段", () => {
    const values = [1, 2, 3, 4, 5];
    const visual = finishArray(values, runWindow(values, 3));
    assert.equal(visual.bestSum, 12);
    assert.deepEqual([...visual.sorted], [2, 3, 4]);
});
