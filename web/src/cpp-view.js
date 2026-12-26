/**
 * 把算法内部那几行步骤代码包成一份能读的 C++，并给出实时编辑时的图例。
 * offset 是包进去的行数，高亮时要加回去，才对得上代码列表。
 */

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
} from "./algorithms.js";

function program(before, body, after) {
    return { lines: [...before, ...body, ...after], offset: before.length };
}

const include = ["#include <bits/stdc++.h>", "using namespace std;", ""];

const PROGRAMS = {
    bfs: program(
        [
            ...include,
            "void visit(int node) {",
            "    (void)node;",
            "}",
            "",
            "void bfs(const vector<vector<int>>& adj, int start) {",
            "    queue<int> queue;",
            "    unordered_set<int> visited;",
            "    int current = 0;",
        ],
        BFS_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<vector<int>> adj(7);",
            "    bfs(adj, 0);",
            "    return 0;",
            "}",
        ],
    ),
    dfs: program(
        [
            ...include,
            "void visit(int node) {",
            "    (void)node;",
            "}",
            "",
            "void dfs(const vector<vector<int>>& adj, int start) {",
            "    stack<int> stack;",
            "    unordered_set<int> visited;",
            "    int current = 0;",
        ],
        DFS_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<vector<int>> adj(7);",
            "    dfs(adj, 0);",
            "    return 0;",
            "}",
        ],
    ),
    dijkstra: program(
        [
            ...include,
            "struct Edge { int to; int weight; };",
            "struct Graph {",
            "    vector<vector<Edge>> neighbors;",
            "    const vector<Edge>& getNeighbors(int node) const { return neighbors[node]; }",
            "};",
            "",
            "void dijkstra(const Graph& graph, int start) {",
            "    vector<int> dist(graph.neighbors.size(), INT_MAX);",
            "    unordered_set<int> visited;",
            "    priority_queue<pair<int, int>, vector<pair<int, int>>, greater<>> pq;",
        ],
        DIJKSTRA_CODE,
        [
            "}",
            "",
            "int main() {",
            "    Graph graph;",
            "    dijkstra(graph, 0);",
            "    return 0;",
            "}",
        ],
    ),
    prim: program(
        [
            ...include,
            "struct Edge { int to; int weight; };",
            "struct Graph {",
            "    vector<vector<Edge>> neighbors;",
            "    const vector<Edge>& getNeighbors(int node) const { return neighbors[node]; }",
            "};",
            "int pickStartNode(const Graph&) { return 0; }",
            "",
            "void prim(const Graph& graph) {",
            "    unordered_set<int> inTree;",
            "    priority_queue<tuple<int, int, int>, vector<tuple<int, int, int>>, greater<>> pq;",
        ],
        PRIM_CODE,
        [
            "}",
            "",
            "int main() {",
            "    Graph graph;",
            "    prim(graph);",
            "    return 0;",
            "}",
        ],
    ),
    kruskal: program(
        [
            ...include,
            "struct Edge { int from; int to; int weight; };",
            "struct Graph {",
            "    int nodeCount = 0;",
            "    vector<Edge> edges;",
            "    int nodes() const { return nodeCount; }",
            "    vector<Edge> getEdges() const { return edges; }",
            "};",
            "struct DisjointSet {",
            "    explicit DisjointSet(int) {}",
            "    int find(int node) const { return node; }",
            "    void unite(int, int) {}",
            "};",
            "bool byWeight(const Edge& left, const Edge& right) { return left.weight < right.weight; }",
            "void use(const Edge&) {}",
            "",
            "void kruskal(const Graph& graph) {",
        ],
        KRUSKAL_CODE,
        [
            "}",
            "",
            "int main() {",
            "    Graph graph;",
            "    kruskal(graph);",
            "    return 0;",
            "}",
        ],
    ),
    topo: program(
        [
            ...include,
            "struct Node { int id; };",
            "struct Edge { int to; };",
            "struct Graph {",
            "    vector<Node> nodeList;",
            "    vector<vector<Edge>> neighbors;",
            "    const vector<Node>& nodes() const { return nodeList; }",
            "    const vector<Edge>& getNeighbors(int node) const { return neighbors[node]; }",
            "};",
            "",
            "void topo(const Graph& graph) {",
            "    map<int, int> indegree;",
            "    queue<int> queue;",
            "    int current = 0;",
        ],
        TOPO_CODE,
        [
            "}",
            "",
            "int main() {",
            "    Graph graph;",
            "    topo(graph);",
            "    return 0;",
            "}",
        ],
    ),
    bubble: program(
        [...include, "void bubbleSort(vector<int>& arr, int n) {"],
        BUBBLE_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<int> arr = {5, 1, 4, 2, 8, 3};",
            "    bubbleSort(arr, (int)arr.size());",
            "    return 0;",
            "}",
        ],
    ),
    selection: program(
        [...include, "void selectionSort(vector<int>& arr, int n) {"],
        SELECTION_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<int> arr = {5, 1, 4, 2, 8, 3};",
            "    selectionSort(arr, (int)arr.size());",
            "    return 0;",
            "}",
        ],
    ),
    insertion: program(
        [...include, "void insertionSort(vector<int>& arr, int n) {"],
        INSERTION_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<int> arr = {5, 1, 4, 2, 8, 3};",
            "    insertionSort(arr, (int)arr.size());",
            "    return 0;",
            "}",
        ],
    ),
    binary: program(
        [...include],
        BINARY_CODE,
        [
            "",
            "int main() {",
            "    vector<int> arr = {1, 3, 5, 7, 9, 11};",
            "    binarySearch(arr, 7);",
            "    return 0;",
            "}",
        ],
    ),
    window: program(
        [...include, "int maxWindow(const vector<int>& arr, int n, int k) {"],
        WINDOW_CODE,
        [
            "}",
            "",
            "int main() {",
            "    vector<int> arr = {1, 4, 2, 7, 3, 5};",
            "    maxWindow(arr, (int)arr.size(), 3);",
            "    return 0;",
            "}",
        ],
    ),
};

export function presentCode(id) {
    return PROGRAMS[id] || null;
}

export function liveLegend({ graph, structures, drawName, table }) {
    const items = [];
    if (graph) {
        items.push(
            { swatch: "#2f6bff", label: "图节点" },
            { swatch: "#ffe14a", label: "当前节点" },
            { swatch: "#ff7a18", label: "已访问" },
            { swatch: "#ffe14a", label: "选中的边", line: true },
        );
    }
    if (table) {
        items.push(
            { swatch: "#2f6bff", label: table.name ? `vector<vector<int>> ${table.name}` : "二维表" },
            { swatch: "#ffe14a", label: "当前格" },
        );
    } else if (drawName) {
        items.push(
            { swatch: "#2f6bff", label: drawName ? `vector<int> ${drawName}` : "vector<int>" },
            { swatch: "#ffe14a", label: "当前关注" },
            { swatch: "#ff7a18", label: "正在变化" },
            { swatch: "#f4f4f4", label: "已经确定" },
        );
    }
    if (structures?.some((item) => item.kind === "queue")) {
        items.push(
            { swatch: "#ffe14a", label: "queue<int> 队头" },
            { swatch: "#ff7a18", label: "queue<int> 队尾" },
        );
    }
    if (structures?.some((item) => item.kind === "stack")) {
        items.push(
            { swatch: "#2f6bff", label: "stack<int> 栈底" },
            { swatch: "#ff7a18", label: "stack<int> 栈顶" },
        );
    }
    if (structures?.some((item) => item.kind === "pq_max" || item.kind === "pq_min")) {
        items.push({ swatch: "#ff7a18", label: "priority_queue 堆顶" });
    }
    if (structures?.some((item) => item.kind === "map")) {
        items.push({ swatch: "#ffe14a", label: "map 键值对" });
    }
    if (structures?.some((item) => item.kind === "vector")) {
        items.push({ swatch: "#7aa2ff", label: "其他 vector<int>" });
    }
    return items;
}
