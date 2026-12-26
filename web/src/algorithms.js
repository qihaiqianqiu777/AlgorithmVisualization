/**
 * 预制算法的步骤生成。
 * 每一步带上真正对应的代码行，代码区按这一行高亮。
 * 图和数组的画面状态也在这里推进（applyGraphStep / applyArrayStep），绘图本身在 draw.js。
 */

export const BFS_CODE = [
    "queue.push(start);",
    "visited.insert(start);",
    "while (!queue.empty()) {",
    "    current = queue.front(); queue.pop();",
    "    visit(current);",
    "    for (int neighbor : adj[current]) {",
    "        if (!visited.contains(neighbor)) {",
    "            visited.insert(neighbor);",
    "            queue.push(neighbor);",
    "        }",
    "    }",
    "}",
];

export const DFS_CODE = [
    "stack.push(start);",
    "while (!stack.empty()) {",
    "    current = stack.top(); stack.pop();",
    "    if (visited.contains(current)) {",
    "        continue;",
    "    }",
    "    visited.insert(current);",
    "    visit(current);",
    "    for (int neighbor : adj[current]) {",
    "        if (!visited.contains(neighbor)) {",
    "            stack.push(neighbor);",
    "        }",
    "    }",
    "}",
];

export const DIJKSTRA_CODE = [
    "dist[start] = 0;",
    "pq.push({0, start});",
    "while (!pq.empty()) {",
    "    const auto [currentDist, current] = pq.top();",
    "    pq.pop();",
    "    if (visited.contains(current)) {",
    "        continue;",
    "    }",
    "    visited.insert(current);",
    "    for (const auto& edge : graph.getNeighbors(current)) {",
    "        const int candidate = currentDist + edge.weight;",
    "        if (candidate < dist[edge.to]) {",
    "            dist[edge.to] = candidate;",
    "            pq.push({candidate, edge.to});",
    "        }",
    "    }",
    "}",
];

export const PRIM_CODE = [
    "const int start = pickStartNode(graph);",
    "pq.push({0, -1, start});",
    "while (!pq.empty()) {",
    "    const auto [weight, parent, current] = pq.top();",
    "    pq.pop();",
    "    if (inTree.contains(current)) {",
    "        continue;",
    "    }",
    "    inTree.insert(current);",
    "    visit(current);",
    "    for (const auto& edge : graph.getNeighbors(current)) {",
    "        if (!inTree.contains(edge.to)) {",
    "            pq.push({edge.weight, current, edge.to});",
    "        }",
    "    }",
    "}",
];

export const KRUSKAL_CODE = [
    "DisjointSet dsu(graph.nodes());",
    "auto edges = graph.getEdges();",
    "sort(edges.begin(), edges.end(), byWeight);",
    "for (const auto& edge : edges) {",
    "    if (dsu.find(edge.from) == dsu.find(edge.to)) {",
    "        continue;",
    "    }",
    "    dsu.unite(edge.from, edge.to);",
    "    use(edge);",
    "}",
];

export const TOPO_CODE = [
    "for (const auto& node : graph.nodes()) indegree[node.id] = 0;",
    "for (const auto& node : graph.nodes()) {",
    "    for (const auto& edge : graph.getNeighbors(node.id)) ++indegree[edge.to];",
    "}",
    "for (const auto& node : graph.nodes()) if (indegree[node.id] == 0) queue.push(node.id);",
    "while (!queue.empty()) {",
    "    current = queue.front();",
    "    queue.pop();",
    "    visit(current);",
    "    for (const auto& edge : graph.getNeighbors(current)) {",
    "        --indegree[edge.to];",
    "        if (indegree[edge.to] == 0) queue.push(edge.to);",
    "    }",
    "}",
];

export const BUBBLE_CODE = [
    "for (int end = n - 1; end > 0; --end) {",
    "    bool swapped = false;",
    "    for (int i = 0; i < end; ++i) {",
    "        if (arr[i] > arr[i + 1]) {",
    "            std::swap(arr[i], arr[i + 1]);",
    "            swapped = true;",
    "        }",
    "    }",
    "    if (!swapped) {",
    "        break;",
    "    }",
    "}",
];

export const SELECTION_CODE = [
    "for (int start = 0; start < n; ++start) {",
    "    int minIndex = start;",
    "    for (int i = start + 1; i < n; ++i) {",
    "        if (arr[i] < arr[minIndex]) {",
    "            minIndex = i;",
    "        }",
    "    }",
    "    if (minIndex != start) {",
    "        std::swap(arr[start], arr[minIndex]);",
    "    }",
    "}",
];

export const INSERTION_CODE = [
    "for (int i = 1; i < n; ++i) {",
    "    const int key = arr[i];",
    "    int j = i;",
    "    while (j > 0 && arr[j - 1] > key) {",
    "        arr[j] = arr[j - 1];",
    "        --j;",
    "    }",
    "    arr[j] = key;",
    "}",
];

export const BINARY_CODE = [
    "int binarySearch(const vector<int>& arr, int target) {",
    "    int left = 0;",
    "    int right = (int)arr.size() - 1;",
    "    while (left <= right) {",
    "        int mid = left + (right - left) / 2;",
    "        if (arr[mid] == target) {",
    "            return mid;",
    "        } else if (arr[mid] < target) {",
    "            left = mid + 1;",
    "        } else {",
    "            right = mid - 1;",
    "        }",
    "    }",
    "    return -1;",
    "}",
];

export const WINDOW_CODE = [
    "int currentSum = 0;",
    "for (int i = 0; i < k; ++i) {",
    "    currentSum += arr[i];",
    "}",
    "int bestSum = currentSum;",
    "int bestStart = 0;",
    "for (int end = k; end < n; ++end) {",
    "    currentSum += arr[end];",
    "    currentSum -= arr[end - k];",
    "    const int start = end - k + 1;",
    "    if (currentSum > bestSum) {",
    "        bestSum = currentSum;",
    "        bestStart = start;",
    "    }",
    "}",
    "return bestStart;",
];

function op(type, cur = -1, next = -1, codeLine = -1, duration = 0.4, extra = {}) {
    return { type, cur, next, codeLine, duration, value: 0, ...extra };
}

function emptySteps(note) {
    return [op("Highlight", -1, -1, 0, 0.3, { role: "empty", note })];
}

function noteUnreached(operations, graph, reached, codeLine) {
    const leftOut = graph.nodes.filter((node) => !reached.has(node.id)).length;
    if (leftOut > 0) {
        operations.push(op("Highlight", -1, -1, codeLine, 0.35, { role: "partial", leftOut }));
    }
}

function pickStart(graph) {
    if (graph.startId != null && graph.adj.has(graph.startId)) {
        return graph.startId;
    }
    let best = Infinity;
    for (const node of graph.nodes) {
        if (node.id < best) best = node.id;
    }
    return best;
}

function neighbors(graph, id) {
    return graph.adj.get(id) ?? [];
}

function heapPush(heap, item, less) {
    heap.push(item);
    let index = heap.length - 1;
    while (index > 0) {
        const parent = (index - 1) >> 1;
        if (!less(heap[index], heap[parent])) break;
        [heap[index], heap[parent]] = [heap[parent], heap[index]];
        index = parent;
    }
}

function heapPop(heap, less) {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length === 0) return top;
    heap[0] = last;
    let index = 0;
    for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < heap.length && less(heap[left], heap[smallest])) smallest = left;
        if (right < heap.length && less(heap[right], heap[smallest])) smallest = right;
        if (smallest === index) break;
        [heap[index], heap[smallest]] = [heap[smallest], heap[index]];
        index = smallest;
    }
    return top;
}

export function runBfs(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const visited = new Set();
    const queue = [];
    const start = pickStart(graph);

    queue.push(start);
    operations.push(op("ActivateNode", start, -1, 0, 0.45, { role: "select" }));
    visited.add(start);
    operations.push(op("VisitNode", start, -1, 1, 0.35, { role: "visit" }));

    while (queue.length) {
        operations.push(op("Highlight", -1, -1, 2, 0.2));
        const current = queue.shift();
        operations.push(op("ActivateNode", current, -1, 3, 0.45, { role: "select" }));
        operations.push(op("VisitNode", current, -1, 4, 0.45, { role: "visit" }));

        for (const edge of neighbors(graph, current)) {
            operations.push(op("Highlight", current, edge.to, 5, 0.2));
            if (visited.has(edge.to)) continue;
            operations.push(op("Highlight", current, edge.to, 6, 0.2));
            visited.add(edge.to);
            operations.push(op("VisitNode", edge.to, current, 7, 0.35, { role: "visit" }));
            operations.push(op("ActivateNode", edge.to, current, 8, 0.45, { role: "enqueue" }));
            queue.push(edge.to);
        }
    }
    noteUnreached(operations, graph, visited, 11);
    return operations;
}

export function runDfs(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const visited = new Set();
    const stack = [];
    const start = pickStart(graph);

    stack.push(start);
    operations.push(op("ActivateNode", start, -1, 0, 0.45, { role: "select" }));

    while (stack.length) {
        operations.push(op("Highlight", -1, -1, 1, 0.2));
        const current = stack.pop();
        operations.push(op("ActivateNode", current, -1, 2, 0.45, { role: "select" }));

        if (visited.has(current)) {
            operations.push(op("Highlight", current, -1, 3, 0.15));
            operations.push(op("Highlight", current, -1, 4, 0.15, { role: "skip" }));
            continue;
        }

        visited.add(current);
        operations.push(op("VisitNode", current, -1, 6, 0.35, { role: "visit" }));
        operations.push(op("VisitNode", current, -1, 7, 0.45, { role: "visit" }));

        const list = neighbors(graph, current);
        for (let index = list.length - 1; index >= 0; index -= 1) {
            const neighbor = list[index].to;
            operations.push(op("Highlight", current, neighbor, 8, 0.2));
            if (visited.has(neighbor)) continue;
            operations.push(op("Highlight", current, neighbor, 9, 0.2));
            operations.push(op("ActivateNode", neighbor, current, 10, 0.45, { role: "enqueue" }));
            stack.push(neighbor);
        }
    }
    noteUnreached(operations, graph, visited, 12);
    return operations;
}

export function runDijkstra(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const distance = new Map();
    const visited = new Set();
    const heap = [];
    const less = (a, b) => a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1];

    for (const node of graph.nodes) distance.set(node.id, Number.MAX_SAFE_INTEGER);
    const start = pickStart(graph);
    distance.set(start, 0);
    operations.push(op("ActivateNode", start, -1, 0, 0.4, { role: "select", dist: 0 }));
    heapPush(heap, [0, start], less);
    operations.push(op("Highlight", start, -1, 1, 0.2));

    while (heap.length) {
        operations.push(op("Highlight", -1, -1, 2, 0.2));
        const [currentDistance, current] = heapPop(heap, less);
        operations.push(op("ActivateNode", current, -1, 3, 0.2, { role: "select" }));
        operations.push(op("Highlight", current, -1, 4, 0.15));

        if (visited.has(current)) {
            operations.push(op("Highlight", current, -1, 5, 0.15));
            operations.push(op("Highlight", current, -1, 6, 0.15, { role: "skip" }));
            continue;
        }

        visited.add(current);
        operations.push(op("Highlight", current, -1, 8, 0.2));
        operations.push(op("VisitNode", current, -1, 8, 0.4, { role: "visit", dist: currentDistance }));

        for (const edge of neighbors(graph, current)) {
            operations.push(op("Highlight", current, edge.to, 9, 0.2));
            if (currentDistance === Number.MAX_SAFE_INTEGER) continue;
            const candidate = currentDistance + edge.weight;
            operations.push(op("Highlight", current, edge.to, 10, 0.2, { dist: candidate }));
            if (candidate >= distance.get(edge.to)) continue;
            operations.push(op("Highlight", current, edge.to, 11, 0.2));
            distance.set(edge.to, candidate);
            operations.push(op("Highlight", current, edge.to, 12, 0.2));
            heapPush(heap, [candidate, edge.to], less);
            operations.push(op("ActivateNode", edge.to, current, 13, 0.4, {
                role: "enqueue",
                dist: candidate,
            }));
        }
    }
    noteUnreached(operations, graph, visited, 16);
    return operations;
}

export function runPrim(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const heap = [];
    const inTree = new Set();
    const less = (a, b) => {
        if (a[0] !== b[0]) return a[0] < b[0];
        if (a[1] !== b[1]) return a[1] < b[1];
        return a[2] < b[2];
    };
    const start = pickStart(graph);
    operations.push(op("ActivateNode", start, -1, 0, 0.4, { role: "select" }));
    heapPush(heap, [0, -1, start], less);
    operations.push(op("Highlight", start, -1, 1, 0.2));

    while (heap.length) {
        operations.push(op("Highlight", -1, -1, 2, 0.2));
        const [weight, parent, current] = heapPop(heap, less);
        operations.push(op("ActivateNode", current, parent, 3, 0.2, { role: "select", weight }));
        operations.push(op("Highlight", current, parent, 4, 0.15));
        if (inTree.has(current)) {
            operations.push(op("Highlight", current, parent, 5, 0.15));
            operations.push(op("Highlight", current, parent, 6, 0.15, { role: "skip" }));
            continue;
        }
        inTree.add(current);
        operations.push(op("Highlight", current, parent, 8, 0.2));
        operations.push(op("VisitNode", current, parent, 9, 0.4, {
            role: "visit",
            accept: parent >= 0,
            weight,
        }));
        for (const edge of neighbors(graph, current)) {
            operations.push(op("Highlight", current, edge.to, 10, 0.2));
            if (inTree.has(edge.to)) continue;
            operations.push(op("Highlight", current, edge.to, 11, 0.2));
            heapPush(heap, [edge.weight, current, edge.to], less);
            operations.push(op("ActivateNode", edge.to, current, 12, 0.25, {
                role: "enqueue",
                weight: edge.weight,
            }));
        }
    }
    noteUnreached(operations, graph, inTree, 14);
    return operations;
}

function disjointFind(parent, node) {
    if (parent.get(node) !== node) {
        parent.set(node, disjointFind(parent, parent.get(node)));
    }
    return parent.get(node);
}

export function runKruskal(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const parent = new Map();
    const rank = new Map();
    for (const node of graph.nodes) {
        parent.set(node.id, node.id);
        rank.set(node.id, 0);
    }
    operations.push(op("Highlight", -1, -1, 0, 0.2));

    const edges = graph.edges.map((edge) => {
        if (graph.directed || edge.from < edge.to) return { ...edge };
        return { from: edge.to, to: edge.from, weight: edge.weight };
    });
    operations.push(op("Highlight", -1, -1, 1, 0.2));
    edges.sort((lhs, rhs) => {
        if (lhs.weight !== rhs.weight) return lhs.weight - rhs.weight;
        if (lhs.from !== rhs.from) return lhs.from - rhs.from;
        return lhs.to - rhs.to;
    });
    operations.push(op("Highlight", -1, -1, 2, 0.2));

    for (const edge of edges) {
        operations.push(op("Highlight", -1, -1, 3, 0.15));
        operations.push(op("Highlight", edge.from, edge.to, 4, 0.25, { role: "scan", weight: edge.weight }));
        const left = disjointFind(parent, edge.from);
        const right = disjointFind(parent, edge.to);
        if (left === right) {
            operations.push(op("Highlight", edge.from, edge.to, 5, 0.2, { role: "reject", weight: edge.weight }));
            continue;
        }
        operations.push(op("Highlight", edge.from, edge.to, 7, 0.2));
        if (rank.get(left) < rank.get(right)) {
            parent.set(left, right);
        } else {
            parent.set(right, left);
            if (rank.get(left) === rank.get(right)) rank.set(left, rank.get(left) + 1);
        }
        operations.push(op("ActivateNode", edge.from, edge.to, 8, 0.2));
        operations.push(op("ActivateNode", edge.to, edge.from, 8, 0.2));
        operations.push(op("Highlight", edge.from, edge.to, 8, 0.3, { role: "accept", weight: edge.weight }));
        operations.push(op("VisitNode", edge.from, edge.to, 8, 0.2, { role: "accept", weight: edge.weight }));
        operations.push(op("VisitNode", edge.to, edge.from, 8, 0.2, { role: "visit" }));
    }
    const roots = new Set(graph.nodes.map((node) => disjointFind(parent, node.id)));
    operations.push(op("Highlight", -1, -1, 9, 0.25, roots.size > 1
        ? { role: "forest", leftOut: roots.size }
        : {}));
    return operations;
}

export function runTopo(graph) {
    if (!graph.nodes.length) return emptySteps("图里还没有节点。先加几个节点，或点示例图。");
    const operations = [];
    const indegree = new Map();
    const nodeIds = graph.nodes.map((node) => node.id).sort((a, b) => a - b);
    for (const id of nodeIds) indegree.set(id, 0);
    operations.push(op("Highlight", -1, -1, 0, 0.2));

    for (const id of nodeIds) {
        operations.push(op("Highlight", id, -1, 1, 0.15));
        for (const edge of neighbors(graph, id)) {
            indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
            operations.push(op("Highlight", id, edge.to, 2, 0.2));
        }
    }

    const queue = [];
    for (const id of nodeIds) {
        operations.push(op("Highlight", id, -1, 4, 0.15));
        if (indegree.get(id) === 0) {
            queue.push(id);
            operations.push(op("ActivateNode", id, -1, 4, 0.25, { role: "enqueue" }));
        }
    }

    let produced = 0;
    while (queue.length) {
        operations.push(op("Highlight", -1, -1, 5, 0.2));
        const current = queue.shift();
        operations.push(op("ActivateNode", current, -1, 6, 0.2, { role: "select" }));
        operations.push(op("Highlight", current, -1, 7, 0.15));
        operations.push(op("VisitNode", current, -1, 8, 0.25, { role: "visit", order: produced }));
        produced += 1;
        for (const edge of neighbors(graph, current)) {
            operations.push(op("Highlight", current, edge.to, 9, 0.2));
            indegree.set(edge.to, indegree.get(edge.to) - 1);
            operations.push(op("Highlight", current, edge.to, 10, 0.2));
            if (indegree.get(edge.to) === 0) {
                queue.push(edge.to);
                operations.push(op("ActivateNode", edge.to, current, 11, 0.25, { role: "enqueue" }));
            }
        }
    }

    if (produced < nodeIds.length) {
        operations.push(op("Highlight", -1, -1, 13, 0.25, { role: "cycle" }));
    } else {
        operations.push(op("Highlight", -1, -1, 13, 0.2));
    }
    return operations;
}

function markDone(operations, first, last, codeLine) {
    for (let index = first; index <= last; index += 1) {
        operations.push(op("Done", index, -1, codeLine, 0.15));
    }
}

export function runBubble(values) {
    const data = values.slice();
    const operations = [];
    if (data.length < 2) {
        if (data.length === 0) return emptySteps("数组是空的，没有可以排序的元素。");
        return [op("Done", 0, -1, 0, 0.3)];
    }
    const size = data.length;
    for (let end = size - 1; end > 0; end -= 1) {
        let swapped = false;
        operations.push(op("Highlight", end, -1, 0, 0.2));
        operations.push(op("Highlight", -1, -1, 1, 0.2));
        for (let index = 0; index < end; index += 1) {
            operations.push(op("Compare", index, index + 1, 3, 0.3));
            if (data[index] <= data[index + 1]) continue;
            [data[index], data[index + 1]] = [data[index + 1], data[index]];
            swapped = true;
            operations.push(op("Swap", index, index + 1, 4, 0.45));
            operations.push(op("Highlight", index + 1, -1, 5, 0.15));
        }
        if (!swapped) {
            operations.push(op("Highlight", -1, -1, 8, 0.2, { role: "break" }));
            markDone(operations, 0, end, 8);
            return operations;
        }
        operations.push(op("Done", end, -1, 0, 0.15));
    }
    operations.push(op("Done", 0, -1, 11, 0.15));
    return operations;
}

export function runSelection(values) {
    const data = values.slice();
    const operations = [];
    if (data.length < 2) {
        if (data.length === 0) return emptySteps("数组是空的，没有可以排序的元素。");
        return [op("Done", 0, -1, 0, 0.3)];
    }
    const size = data.length;
    for (let start = 0; start < size; start += 1) {
        let minIndex = start;
        operations.push(op("Highlight", start, -1, 0, 0.2));
        operations.push(op("Highlight", minIndex, -1, 1, 0.2));
        for (let index = start + 1; index < size; index += 1) {
            operations.push(op("Compare", minIndex, index, 3, 0.3));
            if (data[index] >= data[minIndex]) continue;
            minIndex = index;
            operations.push(op("Highlight", start, minIndex, 4, 0.2));
        }
        if (minIndex !== start) {
            operations.push(op("Highlight", start, minIndex, 7, 0.2));
            [data[start], data[minIndex]] = [data[minIndex], data[start]];
            operations.push(op("Swap", start, minIndex, 8, 0.45));
        }
        operations.push(op("Done", start, -1, 0, 0.15));
    }
    return operations;
}

export function runInsertion(values) {
    const data = values.slice();
    const operations = [];
    if (data.length < 2) {
        if (data.length === 0) return emptySteps("数组是空的，没有可以排序的元素。");
        return [op("Done", 0, -1, 0, 0.3)];
    }
    const size = data.length;
    for (let index = 1; index < size; index += 1) {
        const key = data[index];
        let current = index;
        operations.push(op("Highlight", index, -1, 0, 0.2));
        operations.push(op("Highlight", index, -1, 1, 0.2, { value: key }));
        operations.push(op("Highlight", current, -1, 2, 0.15));
        while (current > 0) {
            operations.push(op("Compare", current - 1, current, 3, 0.3));
            if (data[current - 1] <= key) break;
            data[current] = data[current - 1];
            operations.push(op("Assign", current, current - 1, 4, 0.35, { value: data[current] }));
            current -= 1;
            operations.push(op("Highlight", current, -1, 5, 0.15));
        }
        data[current] = key;
        operations.push(op("Assign", current, index, 7, 0.35, { value: key }));
    }
    markDone(operations, 0, size - 1, 7);
    return operations;
}

export function runBinary(values, target) {
    const operations = [];
    let left = 0;
    let right = values.length - 1;
    let found = -1;
    while (left <= right) {
        const mid = left + Math.floor((right - left) / 2);
        operations.push(op("Search", mid, -1, 5, 0.35, { value: target, left, right }));
        if (values[mid] === target) {
            operations.push(op("Done", mid, -1, 6, 0.4, { value: target, left, right, found: true }));
            found = mid;
            break;
        }
        if (values[mid] < target) {
            operations.push(op("Highlight", mid, -1, 7, 0.2, { left, right }));
            left = mid + 1;
            operations.push(op("Highlight", mid, -1, 8, 0.2, { left, right }));
        } else {
            operations.push(op("Highlight", mid, -1, 9, 0.2, { left, right }));
            right = mid - 1;
            operations.push(op("Highlight", mid, -1, 10, 0.2, { left, right }));
        }
    }
    if (found < 0) {
        operations.push(op("Highlight", -1, -1, 13, 0.3, { value: target, found: false }));
    }
    return operations;
}

export function runWindow(values, windowSize) {
    const operations = [];
    if (!values.length) return emptySteps("数组是空的，窗口没有可以滑动的数据。");
    const size = values.length;
    const k = Math.min(Math.max(1, windowSize), size);
    let currentSum = 0;
    operations.push(op("Highlight", -1, -1, 0, 0.2));
    for (let index = 0; index < k; index += 1) {
        operations.push(op("Highlight", -1, -1, 1, 0.15));
        currentSum += values[index];
        operations.push(op("Window", 0, index, 2, 0.25, { value: currentSum, bestSum: currentSum }));
    }
    let bestSum = currentSum;
    let bestStart = 0;
    operations.push(op("Window", 0, k - 1, 4, 0.25, { value: bestSum, bestSum }));
    operations.push(op("Highlight", -1, -1, 5, 0.2, { value: bestStart }));

    for (let end = k; end < size; end += 1) {
        operations.push(op("Highlight", -1, -1, 6, 0.15));
        currentSum += values[end];
        operations.push(op("Window", end - k, end, 7, 0.25, { value: currentSum, bestSum }));
        currentSum -= values[end - k];
        operations.push(op("Window", end - k + 1, end, 8, 0.25, { value: currentSum, bestSum }));
        const start = end - k + 1;
        operations.push(op("Window", start, end, 9, 0.25, { value: currentSum, bestSum }));
        if (currentSum <= bestSum) continue;
        operations.push(op("Highlight", -1, -1, 10, 0.2, { value: currentSum }));
        bestSum = currentSum;
        operations.push(op("Highlight", -1, -1, 11, 0.15, { value: bestSum, bestSum }));
        bestStart = start;
        operations.push(op("Window", bestStart, bestStart + k - 1, 12, 0.3, { value: bestSum, bestSum, best: true }));
    }
    operations.push(op("Highlight", -1, -1, 15, 0.2, { value: bestSum, bestSum }));
    for (let index = bestStart; index < bestStart + k; index += 1) {
        operations.push(op("Done", index, -1, 15, 0.12, { value: bestSum, bestSum }));
    }
    return operations;
}

export function createGraphVisual() {
    return {
        nodeState: new Map(),
        visitOrder: [],
        parent: new Map(),
        accepted: new Set(),
        focusNode: -1,
        focusEdge: null,
        distance: new Map(),
        order: new Map(),
        cycle: false,
        compares: 0,
    };
}

function edgeKey(from, to, directed) {
    if (directed) return `${from}->${to}`;
    const left = Math.min(from, to);
    const right = Math.max(from, to);
    return `${left}--${right}`;
}

export function applyGraphStep(visual, step, algoId, directed = false) {
    if (step.type === "Trace") return;
    visual.focusNode = step.cur >= 0 ? step.cur : -1;
    visual.focusEdge = step.cur >= 0 && step.next >= 0 ? [step.cur, step.next] : null;

    const remembersDistance = step.role === "enqueue" || step.role === "visit" || (step.role === "select" && step.dist != null);
    if (remembersDistance && step.dist != null && step.cur >= 0) {
        visual.distance.set(step.cur, step.dist);
    }

    if (step.type === "ActivateNode" && step.cur >= 0) {
        if (visual.nodeState.get(step.cur) !== "visited") {
            visual.nodeState.set(step.cur, "active");
        }
        if (step.role === "enqueue" && step.next >= 0) {
            visual.parent.set(step.cur, step.next);
        }
    }

    if (step.type === "VisitNode" && step.cur >= 0) {
        visual.nodeState.set(step.cur, "visited");
        if (!visual.visitOrder.includes(step.cur)) visual.visitOrder.push(step.cur);
        if (step.order != null) visual.order.set(step.cur, step.order);
        if (step.dist != null) visual.distance.set(step.cur, step.dist);
        if (step.accept && step.next >= 0) {
            visual.accepted.add(edgeKey(step.next, step.cur, false));
        }
        if ((algoId === "bfs" || algoId === "dfs" || algoId === "dijkstra") && visual.parent.has(step.cur)) {
            visual.accepted.add(edgeKey(visual.parent.get(step.cur), step.cur, algoId === "dijkstra" && directed));
        }
    }

    if (step.role === "accept" && step.cur >= 0 && step.next >= 0) {
        visual.accepted.add(edgeKey(step.cur, step.next, false));
    }

    if (step.role === "cycle") visual.cycle = true;
}

export function createArrayVisual(values) {
    return {
        original: values.slice(),
        display: values.slice(),
        highlights: [],
        sorted: new Set(),
        mode: "none",
        range: null,
        focus: -1,
        swap: null,
        windowSum: null,
        bestSum: null,
        found: null,
        compares: 0,
        swaps: 0,
        assigns: 0,
    };
}

export function settleArraySwap(visual) {
    if (!visual.swap) return;
    const { i, j } = visual.swap;
    if (i >= 0 && j >= 0 && i < visual.display.length && j < visual.display.length) {
        [visual.display[i], visual.display[j]] = [visual.display[j], visual.display[i]];
        if (Array.isArray(visual.shown) && i < visual.shown.length && j < visual.shown.length) {
            [visual.shown[i], visual.shown[j]] = [visual.shown[j], visual.shown[i]];
        }
    }
    visual.swap = null;
}

export function applyArrayStep(visual, step) {
    if (step.type === "Trace") {
        settleArraySwap(visual);
        return;
    }
    settleArraySwap(visual);
    if (step.bars && step.type !== "Swap") visual.display = step.bars.slice();
    visual.highlights = [];
    visual.mode = "none";
    visual.focus = step.cur;
    if (step.left != null && step.right != null) {
        visual.range = { left: step.left, right: step.right, mid: step.cur };
    }

    if (step.type === "Compare" || step.type === "Highlight" || step.type === "Search") {
        visual.mode = step.type === "Search" ? "search" : "compare";
        if (step.cur >= 0) visual.highlights.push(step.cur);
        if (step.next >= 0 && step.next !== step.cur) visual.highlights.push(step.next);
        if (step.type === "Compare") visual.compares += 1;
    } else if (step.type === "Swap") {
        visual.mode = "swap";
        visual.swaps += 1;
        if (step.cur >= 0 && step.next >= 0 && step.cur !== step.next) {
            visual.highlights.push(step.cur, step.next);
            visual.swap = { i: step.cur, j: step.next, duration: step.duration };
        }
    } else if (step.type === "Assign") {
        visual.mode = "assign";
        visual.assigns += 1;
        if (step.cur >= 0 && step.cur < visual.display.length) {
            visual.display[step.cur] = step.value;
            visual.highlights.push(step.cur);
        }
        if (step.next >= 0 && step.next < visual.display.length && step.next !== step.cur) {
            visual.highlights.push(step.next);
        }
    } else if (step.type === "Window") {
        visual.mode = "window";
        visual.windowSum = step.value;
        if (step.bestSum != null) visual.bestSum = step.bestSum;
        if (step.cur >= 0 && step.next >= step.cur) {
            for (let index = step.cur; index <= step.next && index < visual.display.length; index += 1) {
                visual.highlights.push(index);
            }
        }
    } else if (step.type === "Done") {
        visual.mode = "none";
        if (step.found) visual.found = step.cur;
        if (step.cur >= 0 && step.cur < visual.display.length) {
            visual.sorted.add(step.cur);
            visual.highlights = [step.cur];
            visual.mode = step.found ? "found" : "done";
        }
        if (step.bestSum != null) visual.bestSum = step.bestSum;
    }
}

export function describeOp(algoId, step) {
    if (!step) return "可以改数据，然后播放或单步。";
    if (step.role === "empty") return step.note || "没有可以演示的数据。";
    if (step.role === "partial") return `从起点出发，还有 ${step.leftOut} 个节点走不到。图不连通时，只会处理连得到的那一部分。`;
    if (step.role === "forest") return `图不连通，最后得到 ${step.leftOut} 棵树，而不是一棵。`;
    if (step.type === "Trace") return "执行这一行。";
    if (step.role === "reject") return `边 ${step.cur} — ${step.next} 会成环，不选。`;
    if (step.role === "cycle") return "还有节点没排出来：图里存在环，或者有边的方向走不回去。";
    if (step.role === "break") return "这一轮没有交换，剩下的部分已经有序。";
    if (step.role === "skip") return `节点 ${step.cur} 已经处理过，跳过。`;
    if (step.type === "VisitNode") {
        const extra = step.dist != null ? `，最短距离 ${step.dist}` : "";
        return `访问节点 ${step.cur}${extra}。`;
    }
    if (step.type === "ActivateNode" && step.role === "enqueue" && step.next >= 0) {
        return `从节点 ${step.next} 扩展到节点 ${step.cur}。`;
    }
    if (step.type === "ActivateNode" && step.cur >= 0) return `选中节点 ${step.cur}。`;
    if (step.role === "accept") return `选中边 ${Math.min(step.cur, step.next)} — ${Math.max(step.cur, step.next)}。`;
    if (step.type === "Highlight" && step.cur >= 0 && step.next >= 0) {
        return `查看边 ${step.cur} — ${step.next}。`;
    }
    if (step.type === "Highlight" && step.cur >= 0) return `查看节点 ${step.cur}。`;
    if (step.type === "Compare") return `比较下标 ${step.cur} 和 ${step.next}。`;
    if (step.type === "Swap") return `交换下标 ${step.cur} 和 ${step.next}。`;
    if (step.type === "Assign") return `把下标 ${step.cur} 写成 ${step.value}。`;
    if (step.type === "Window") return `窗口 [${step.cur}, ${step.next}] 的和是 ${step.value}。`;
    if (step.type === "Search") return `检查中点下标 ${step.cur}（值将和目标比较）。`;
    if (step.type === "Done" && algoId === "binary") {
        return step.cur >= 0 ? `在下标 ${step.cur} 找到目标。` : "没有找到目标。";
    }
    if (step.type === "Done" && step.cur >= 0) return `下标 ${step.cur} 已经确定。`;
    return "继续下一步。";
}

export function edgeId(from, to, directed) {
    return edgeKey(from, to, directed);
}
