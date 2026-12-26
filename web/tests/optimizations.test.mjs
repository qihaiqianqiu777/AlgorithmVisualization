import assert from "node:assert/strict";
import test from "node:test";
import {
    drawSpecFromSource,
    graphSpecFromSource,
    maskNonCode,
    parseMapValue,
    RECURSION_SOURCE,
    prepareFluxaSource,
    runLiveCode,
    syncArraySource,
} from "../src/fluxa-runner.js";
import { applyArrayStep, createArrayVisual, settleArraySwap } from "../src/algorithms.js";
import { CATALOG } from "../src/catalog.js";
import { createCompareState, replayCompareTo } from "../src/compare.js";
import { barHeightForValue, extractArrayPointers, hitBar, hitCallTreeNode, layoutCallTree } from "../src/draw.js";
import { createGroup, createUserFile, emptyStore, exportWorkspaceJson, mergeWorkspaceJson, renameUserFile } from "../src/files.js";
import { encodeGif } from "../src/gif.js";
import { LIVE_PRESETS, liveSourceForAlgo } from "../src/live-templates.js";
import {
    decodeSource,
    decodeSourceCompact,
    encodeSource,
    encodeSourceCompact,
    parseRoute,
    shareHashCompact,
} from "../src/share.js";

test("词法屏蔽不会误改块注释和字符串里的 queue/stack 调用", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;

int main() {
    queue<int> q;
    /* q.push(999); q.pop(); */
    string note = "q.push(888)";
    q.push(42);
    int x = q.front();
    q.pop();
    return 0;
}
`;
    const masked = maskNonCode(source);
    assert.equal(masked.length, source.length);
    assert.equal(masked.includes("999"), false);
    assert.equal(masked.includes("888"), false);

    const prepared = prepareFluxaSource(source);
    assert.match(prepared.source, /\/\* q\.push\(999\); q\.pop\(\); \*\//);
    assert.match(prepared.source, /"q\.push\(888\)"/);
    assert.match(prepared.source, /__av_qpush\(q, 42\)/);

    const res = runLiveCode(source);
    assert.ok(res.ops.length > 0);
});

test("不写 addEdge，直接用 adj[u].push_back(v) 也能识别成图并执行", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<vector<int>> adj(4);
    adj[0].push_back(1);
    adj[1].push_back(0);
    adj[1].push_back(2);
    adj[2].push_back(3);
    bool visited[4];
    visited[0] = true;
    visited[1] = true;
    return 0;
}
`;
    const spec = graphSpecFromSource(source);
    assert.equal(spec.count, 4);
    assert.equal(spec.edges.length, 3);

    const res = runLiveCode(source);
    assert.equal(res.kind, "graph");
    assert.deepEqual(res.visits, [0, 1]);
});

test("快照去重：连续未变化的数组与调用栈复用引用，减少冗余深拷贝", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {5, 1, 4, 2};
    int sum = 0;
    for (int i = 0; i < 4; ++i) {
        sum += arr[i];
    }
    return 0;
}
`;
    const res = runLiveCode(source);
    assert.ok(res.ops.length > 4);
    let sharedBars = 0;
    for (let i = 1; i < res.ops.length; i += 1) {
        if (res.ops[i].bars && res.ops[i].bars === res.ops[i - 1].bars) sharedBars += 1;
    }
    assert.ok(sharedBars > 0, "未改动的柱状数组快照应复用同一引用");
});

test("分享链接使用 deflate 压缩，且兼容旧版未压缩链接", async () => {
    const source = `#include <bits/stdc++.h>
using namespace std;
// 测试中文注释与重复代码压缩率
int main() {
    vector<int> arr = {5, 1, 4, 2, 8, 3, 9, 7, 6};
    for (int end = (int)arr.size() - 1; end > 0; --end) {
        for (int i = 0; i < end; ++i) {
            if (arr[i] > arr[i + 1]) swap(arr[i], arr[i + 1]);
        }
    }
    return 0;
}
`;
    const plain = encodeSource(source);
    const compact = await encodeSourceCompact(source);
    assert.ok(compact.startsWith("z:"));
    assert.ok(compact.length < plain.length, `压缩后(${compact.length})应短于原文(${plain.length})`);
    assert.equal(await decodeSourceCompact(compact), source);

    // 兼容旧版未压缩 token
    assert.equal(decodeSource(plain), source);
    assert.equal(await decodeSourceCompact(plain), source);

    const hash = await shareHashCompact(source, [7, 3]);
    const route = parseRoute(hash);
    assert.deepEqual(route.breakpoints, [3, 7]);
    assert.equal(await decodeSourceCompact(route.code), source);
});

test("GIF 调色板保留小面积主题高亮色，不被大面积暗底挤掉", () => {
    const width = 40;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    // 填充大面积深底 + 轻微渐变灰噪点
    for (let i = 0; i < width * height; i += 1) {
        const shade = 16 + (i % 64);
        data[i * 4] = shade;
        data[i * 4 + 1] = shade;
        data[i * 4 + 2] = shade;
        data[i * 4 + 3] = 255;
    }
    // 仅 16 个像素的焦点蓝 #2f6bff (47, 107, 255)
    for (let i = 0; i < 16; i += 1) {
        data[i * 4] = 47;
        data[i * 4 + 1] = 107;
        data[i * 4 + 2] = 255;
        data[i * 4 + 3] = 255;
    }
    const bytes = encodeGif([{ width, height, data }], 12);
    // 检查全局调色板（偏移 13，长度 256*3）是否包含焦点蓝
    let foundBlue = false;
    for (let offset = 13; offset < 13 + 256 * 3; offset += 3) {
        if (Math.abs(bytes[offset] - 47) <= 8 && Math.abs(bytes[offset + 1] - 107) <= 8 && Math.abs(bytes[offset + 2] - 255) <= 8) {
            foundBlue = true;
            break;
        }
    }
    assert.equal(foundBlue, true, "焦点蓝应保留在 GIF 调色板中");
});

test("全部 11 个内置算法的一键转实时编辑模板均可直接通过 Fluxa 编译并产出步骤", () => {
    const ids = [
        "bubble",
        "selection",
        "insertion",
        "binary",
        "window",
        "bfs",
        "dfs",
        "topo",
        "dijkstra",
        "prim",
        "kruskal",
    ];
    for (const id of ids) {
        const source = liveSourceForAlgo(id);
        assert.ok(source && source.includes("int main()"), `${id} 应生成完整 C++ 代码`);
        const result = runLiveCode(source);
        assert.ok(result.ops.length > 0, `${id} 转换后的代码应生成可播放步骤`);
    }
});

test("柱状图指针提取识别下标变量并过滤 sum/ans/n 等非指针变量", () => {
    const vars = {
        locals: [
            { name: "lo", value: "0" },
            { name: "mid", value: "2" },
            { name: "hi", value: "5" },
            { name: "i", value: "2" },
            { name: "n", value: "6" },
            { name: "sum", value: "4" },
            { name: "outOfRange", value: "99" },
        ],
    };
    const map = extractArrayPointers(vars, 6);
    assert.deepEqual(map.get(0), ["lo"]);
    assert.deepEqual(map.get(2), ["mid", "i"]);
    assert.deepEqual(map.get(5), ["hi"]);
    assert.equal(map.has(4), false);
});

test("实时编辑支持传入 cin 标准输入并捕获 cout 标准输出", () => {
    const source = `#include <bits/stdc++.h>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<int> arr(n);
    int sum = 0;
    for (int i = 0; i < n; ++i) {
        cin >> arr[i];
        sum += arr[i];
    }
    cout << "sum=" << sum << endl;
    return 0;
}
`;
    const res = runLiveCode(source, "4 10 20 30 40");
    assert.equal(res.stdout.trim(), "sum=100");
    assert.deepEqual(res.finalArr, [10, 20, 30, 40]);
});

test("工作区 JSON 备份与恢复可完整保留自建文件、栏目与断点", () => {
    const origin = emptyStore();
    const g = createGroup(origin, "动态规划");
    const f = createUserFile(origin, "int main() { return 0; }");
    renameUserFile(origin, f.id, "dp.cpp");
    origin.placement[f.id] = g.id;
    origin.breakpoints[f.id] = [3, 7];

    const json = exportWorkspaceJson(origin);
    const target = emptyStore();
    const summary = mergeWorkspaceJson(target, json);
    assert.equal(summary.addedFiles, 1);
    assert.equal(summary.addedGroups, 1);
    assert.equal(target.files[0].name, "dp.cpp");
    assert.equal(target.placement[f.id], g.id);
    assert.deepEqual(target.breakpoints[f.id], [3, 7]);
});

test("递归函数会生成完整调用树，且每一步记录当前活跃调用帧", () => {
    const res = runLiveCode(RECURSION_SOURCE);
    assert.ok(Array.isArray(res.callTree) && res.callTree.length >= 10, "fib(0..5) 应产生多层递归调用节点");
    assert.ok(res.callTree.some((node) => node.fn === "fib" && node.depth >= 2), "应记录嵌套递归深度");
    assert.ok(res.callTree.every((node) => node.enteredAt >= 1 && node.exitedAt >= node.enteredAt));
    assert.ok(res.ops.some((step) => step.activeCallId >= 0));
});

test("冒泡交换落位后 shown 高度与 display 同步交换，不会出现柱高错位", () => {
    const visual = createArrayVisual([5, 1, 4, 2]);
    visual.shown = [5, 1, 4, 2];
    applyArrayStep(visual, { type: "Swap", cur: 0, next: 1, duration: 0.4 });
    settleArraySwap(visual);
    assert.deepEqual(visual.display, [1, 5, 4, 2]);
    assert.deepEqual(visual.shown, [1, 5, 4, 2]);
});

test("包含负数的数组柱高按区间线性缩放，不会全部压平到 12px", () => {
    const hLow = barHeightForValue(-8, -8, 3, 200);
    const hMid = barHeightForValue(-1, -8, 3, 200);
    const hHigh = barHeightForValue(3, -8, 3, 200);
    assert.ok(hLow < hMid && hMid < hHigh, "负数柱高应保持严格递增比例");
    assert.ok(hLow >= 16 && hHigh <= 200);
});

test("Round 4: // @algviz tree: 指令自动识别堆树视图", () => {
    const src = `// @algviz tree: heap
#include <bits/stdc++.h>
using namespace std;
int main() {
    vector<int> heap = {9, 5, 7, 1, 3};
    swap(heap[0], heap[4]);
    return 0;
}`;
    const spec = drawSpecFromSource(src);
    assert.equal(spec.name, "heap");
    assert.equal(spec.tree, true);
    const res = runLiveCode(src);
    assert.equal(res.treeView, true);
    assert.deepEqual(res.finalArr, [3, 5, 7, 1, 9]);
});

test("Round 4: map<int, int> 键值对解析与结构追踪含 activeKey", () => {
    assert.deepEqual(parseMapValue("{2: 10, 7: 20}"), [
        { key: "2", value: "10" },
        { key: "7", value: "20" },
    ]);
    const src = `#include <bits/stdc++.h>
using namespace std;
int main() {
    map<int, int> mp;
    mp[2] = 10;
    mp[7] = 20;
    mp[2] = 99;
    return 0;
}`;
    const res = runLiveCode(src);
    const mapStructs = res.ops.flatMap((op) => (op.structures || []).filter((s) => s.kind === "map"));
    assert.ok(mapStructs.length > 0, "应采集到 map 结构快照");
    const lastMap = mapStructs[mapStructs.length - 1];
    assert.equal(lastMap.name, "mp");
    assert.ok(lastMap.entries.some((e) => e.key === "2" && e.value === "99"));
    assert.ok(mapStructs.some((m) => m.activeKey === "7" || m.activeKey === "2"));
});

test("Round 4: priority_queue 大根堆与小根堆词法安全转译并正确弹出", () => {
    const src = `#include <bits/stdc++.h>
using namespace std;
int main() {
    priority_queue<int> maxH;
    priority_queue<int, vector<int>, greater<int>> minH;
    maxH.push(3); maxH.push(9); maxH.push(5);
    minH.push(3); minH.push(9); minH.push(1);
    cout << maxH.top() << "," << minH.top() << "\n";
    maxH.pop(); minH.pop();
    cout << maxH.top() << "," << minH.top() << "\n";
    return 0;
}`;
    const prepared = prepareFluxaSource(src);
    assert.equal(prepared.kinds.get("maxH"), "pq_max");
    assert.equal(prepared.kinds.get("minH"), "pq_min");
    const res = runLiveCode(src);
    assert.equal(res.stdout.trim(), "9,1\n5,3");
    assert.ok(res.ops.some((op) => (op.structures || []).some((s) => s.kind === "pq_max")));
    assert.ok(res.ops.some((op) => (op.structures || []).some((s) => s.kind === "pq_min")));
});

test("Round 4: 5 个高频实时模板全部可编译并完整运行", () => {
    assert.equal(LIVE_PRESETS.length, 5);
    for (const preset of LIVE_PRESETS) {
        const res = runLiveCode(preset.source);
        assert.ok(res.ops.length > 10, `${preset.id} 应生成足够步骤`);
        if (preset.id === "knapsack") {
            assert.equal(res.kind, "table");
            assert.equal(res.stdout.trim(), "11");
        } else if (preset.id === "lcs") {
            assert.equal(res.kind, "table");
            assert.equal(res.stdout.trim(), "4");
        } else if (preset.id === "quicksort") {
            assert.ok(res.callTree.length >= 5);
            assert.deepEqual(res.finalArr, [1, 2, 3, 4, 5, 6, 7, 9]);
        } else if (preset.id === "heapsort") {
            assert.equal(res.treeView, true);
            assert.deepEqual(res.finalArr, [1, 3, 4, 5, 7, 8, 10]);
        }
    }
});

test("Round 4: 调用树节点命中测试返回对应 enteredAt 步数", () => {
    const res = runLiveCode(RECURSION_SOURCE);
    assert.ok(res.callTree.length > 3);
    const { boxes } = layoutCallTree(800, 480, res.callTree, res.ops.length);
    assert.ok(boxes.length > 3);
    const sample = boxes[2];
    const hit = hitCallTreeNode(800, 480, res.callTree, res.ops.length, sample.x, sample.y);
    assert.ok(hit, "点击调用树节点中心应命中");
    assert.equal(hit.id, sample.node.id);
    assert.equal(hit.enteredAt, sample.node.enteredAt);
});

test("Round 4: 代码行级执行热点统计 lineHits 与总步数一致", () => {
    const res = runLiveCode(RECURSION_SOURCE);
    const sum = Object.values(res.lineHits).reduce((acc, n) => acc + n, 0);
    assert.equal(sum, res.ops.length);
    assert.ok(Object.keys(res.lineHits).length >= 3);
});

test("Round 4: 数组柱子命中测试与 syncArraySource 源码写回", () => {
    const hit = hitBar(800, 400, [5, 1, 4, 2, 8], 400, 320, null);
    assert.ok(hit && hit.index === 2 && hit.value === 4);
    const src = `int main() {
    vector<int> arr = {5, 1, 4, 2, 8};
    return 0;
}`;
    const synced = syncArraySource(src, "arr", [5, 1, 99, 2, 8]);
    assert.equal(synced.ok, true);
    assert.ok(synced.source.includes("vector<int> arr = {5, 1, 99, 2, 8};"));
});

test("Round 4: 双算法并排对比模式同步重放并完成排序", () => {
    const bubble = CATALOG.find((c) => c.id === "bubble");
    const insertion = CATALOG.find((c) => c.id === "insertion");
    const values = [9, 3, 7, 1, 5, 2];
    const cmp = createCompareState(bubble, insertion, values);
    assert.equal(cmp.maxSteps, Math.max(cmp.primary.ops.length, cmp.secondary.ops.length));
    replayCompareTo(cmp, cmp.maxSteps);
    assert.deepEqual(cmp.primary.visual.display, [1, 2, 3, 5, 7, 9]);
    assert.deepEqual(cmp.secondary.visual.display, [1, 2, 3, 5, 7, 9]);
    assert.ok(cmp.primary.visual.compares > 0 && cmp.secondary.visual.compares > 0);
});
