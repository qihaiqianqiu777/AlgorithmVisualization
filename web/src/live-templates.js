/**
 * 把 11 个内置算法页的当前数据（数组或图）转换成 Fluxa 可直接解释运行的完整 C++ 代码，
 * 让用户在内置演示页点击「改代码试跑」就能无缝进入实时编辑模式，不再割裂成两张皮。
 */

function formatIntList(values, fallback) {
    const list = Array.isArray(values) && values.length ? values : fallback;
    return list.join(", ");
}

function formatGraphSetup(graph) {
    const nodes = graph?.nodes?.length ? graph.nodes : [
        { id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 },
    ];
    const edges = graph?.edges?.length ? graph.edges : [
        { from: 0, to: 1 }, { from: 0, to: 2 },
        { from: 1, to: 3 }, { from: 1, to: 4 },
        { from: 2, to: 5 }, { from: 2, to: 6 },
    ];
    const idMap = new Map(nodes.map((n, idx) => [n.id, idx]));
    const n = Math.max(1, nodes.length);
    const start = idMap.get(graph?.startId) ?? 0;
    const directed = Boolean(graph?.directed);
    const edgeLines = edges
        .filter((e) => idMap.has(e.from) && idMap.has(e.to))
        .map((e) => `    addEdge(adj, ${idMap.get(e.from)}, ${idMap.get(e.to)});`)
        .join("\n");
    return { n, start, directed, edgeLines, edges, idMap };
}

export function liveSourceForAlgo(algoId, context = {}) {
    const values = context.array?.values;
    const target = context.array?.target ?? 18;
    const windowSize = context.array?.windowSize ?? 4;

    if (algoId === "bubble") {
        return `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {${formatIntList(values, [5, 1, 4, 2, 8, 3])}};
    int n = (int)arr.size();
    for (int end = n - 1; end > 0; --end) {
        for (int i = 0; i < end; ++i) {
            if (arr[i] > arr[i + 1]) {
                swap(arr[i], arr[i + 1]);
            }
        }
    }
    return 0;
}
`;
    }

    if (algoId === "selection") {
        return `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {${formatIntList(values, [6, 2, 8, 1, 5, 3])}};
    int n = (int)arr.size();
    for (int i = 0; i < n - 1; ++i) {
        int best = i;
        for (int j = i + 1; j < n; ++j) {
            if (arr[j] < arr[best]) best = j;
        }
        if (best != i) swap(arr[i], arr[best]);
    }
    return 0;
}
`;
    }

    if (algoId === "insertion") {
        return `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {${formatIntList(values, [6, 2, 8, 1, 5, 3])}};
    int n = (int)arr.size();
    for (int i = 1; i < n; ++i) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            --j;
        }
        arr[j + 1] = key;
    }
    return 0;
}
`;
    }

    if (algoId === "binary") {
        const sorted = Array.isArray(values) && values.length
            ? [...values].sort((a, b) => a - b)
            : [3, 8, 12, 18, 25, 31, 42, 56];
        return `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {${sorted.join(", ")}};
    int target = ${target};
    int lo = 0;
    int hi = (int)arr.size() - 1;
    int found = -1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] == target) {
            found = mid;
            break;
        }
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return 0;
}
`;
    }

    if (algoId === "window") {
        const arr = Array.isArray(values) && values.length ? values : [4, 2, 7, 1, 9, 3, 6, 5];
        const k = Math.max(1, Math.min(windowSize, arr.length));
        return `// @algviz draw: arr
#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {${arr.join(", ")}};
    int k = ${k};
    int n = (int)arr.size();
    int sum = 0;
    for (int i = 0; i < k; ++i) sum += arr[i];
    int best = sum;
    int bestStart = 0;
    for (int right = k; right < n; ++right) {
        sum += arr[right] - arr[right - k];
        if (sum > best) {
            best = sum;
            bestStart = right - k + 1;
        }
    }
    return 0;
}
`;
    }

    if (algoId === "bfs") {
        const { n, start, directed, edgeLines } = formatGraphSetup(context.graph);
        return `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
${directed ? "" : "    adj[v].push_back(u);\n"}}

void bfs(vector<vector<int>>& adj, bool visited[], int start) {
    queue<int> q;
    q.push(start);
    visited[start] = true;
    while (!q.empty()) {
        int current = q.front();
        q.pop();
        visit(current);
        for (int neighbor : adj[current]) {
            if (!visited[neighbor]) {
                visited[neighbor] = true;
                q.push(neighbor);
            }
        }
    }
}

int main() {
    vector<vector<int>> adj(${n});
    bool visited[${n}];
${edgeLines}
    bfs(adj, visited, ${start});
    return 0;
}
`;
    }

    if (algoId === "dfs") {
        const { n, start, directed, edgeLines } = formatGraphSetup(context.graph);
        return `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
${directed ? "" : "    adj[v].push_back(u);\n"}}

void dfs(vector<vector<int>>& adj, bool visited[], int start) {
    stack<int> s;
    s.push(start);
    while (!s.empty()) {
        int current = s.top();
        s.pop();
        if (visited[current]) continue;
        visited[current] = true;
        visit(current);
        for (int neighbor : adj[current]) {
            if (!visited[neighbor]) s.push(neighbor);
        }
    }
}

int main() {
    vector<vector<int>> adj(${n});
    bool visited[${n}];
${edgeLines}
    dfs(adj, visited, ${start});
    return 0;
}
`;
    }

    if (algoId === "topo") {
        const { n, edgeLines } = formatGraphSetup(context.graph || {
            nodes: [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
            edges: [
                { from: 0, to: 2 }, { from: 1, to: 2 }, { from: 1, to: 3 },
                { from: 2, to: 4 }, { from: 3, to: 4 }, { from: 4, to: 5 },
            ],
            directed: true,
        });
        return `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
}

int main() {
    int n = ${n};
    vector<vector<int>> adj(${n});
    vector<int> indeg(${n}, 0);
${edgeLines}
    for (int u = 0; u < n; ++u) {
        for (int v : adj[u]) indeg[v] += 1;
    }
    queue<int> q;
    for (int i = 0; i < n; ++i) {
        if (indeg[i] == 0) q.push(i);
    }
    while (!q.empty()) {
        int u = q.front();
        q.pop();
        visit(u);
        for (int v : adj[u]) {
            indeg[v] -= 1;
            if (indeg[v] == 0) q.push(v);
        }
    }
    return 0;
}
`;
    }

    if (algoId === "dijkstra") {
        const { n, start, edges, idMap } = formatGraphSetup(context.graph || {
            nodes: [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
            edges: [
                { from: 0, to: 1, weight: 2 }, { from: 0, to: 2, weight: 5 },
                { from: 1, to: 2, weight: 2 }, { from: 1, to: 3, weight: 2 },
                { from: 2, to: 3, weight: 1 }, { from: 3, to: 4, weight: 3 },
            ],
            startId: 0,
        });
        const wLines = edges
            .filter((e) => idMap.has(e.from) && idMap.has(e.to))
            .map((e) => {
                const u = idMap.get(e.from);
                const v = idMap.get(e.to);
                const w = e.weight ?? 1;
                return `    addEdge(adj, ${u}, ${v}); w[${u}][${v}] = ${w}; w[${v}][${u}] = ${w};`;
            })
            .join("\n");
        return `// @algviz draw: dist
#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}

int main() {
    int n = ${n};
    vector<vector<int>> adj(${n});
    vector<vector<int>> w(${n}, vector<int>(${n}, 999));
${wLines}
    vector<int> dist(${n}, 999);
    bool used[${n}];
    dist[${start}] = 0;
    for (int step = 0; step < n; ++step) {
        int u = -1;
        for (int i = 0; i < n; ++i) {
            if (!used[i] && (u == -1 || dist[i] < dist[u])) u = i;
        }
        if (u == -1 || dist[u] >= 999) break;
        used[u] = true;
        visit(u);
        for (int v : adj[u]) {
            if (dist[u] + w[u][v] < dist[v]) {
                dist[v] = dist[u] + w[u][v];
            }
        }
    }
    return 0;
}
`;
    }

    if (algoId === "prim") {
        const { n, start, edges, idMap } = formatGraphSetup(context.graph || {
            nodes: [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
            edges: [
                { from: 0, to: 1, weight: 2 }, { from: 0, to: 2, weight: 5 },
                { from: 1, to: 2, weight: 2 }, { from: 1, to: 3, weight: 2 },
                { from: 2, to: 3, weight: 1 }, { from: 3, to: 4, weight: 3 },
            ],
            startId: 0,
        });
        const wLines = edges
            .filter((e) => idMap.has(e.from) && idMap.has(e.to))
            .map((e) => {
                const u = idMap.get(e.from);
                const v = idMap.get(e.to);
                const w = e.weight ?? 1;
                return `    addEdge(adj, ${u}, ${v}); w[${u}][${v}] = ${w}; w[${v}][${u}] = ${w};`;
            })
            .join("\n");
        return `// @algviz draw: key
#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}

int main() {
    int n = ${n};
    vector<vector<int>> adj(${n});
    vector<vector<int>> w(${n}, vector<int>(${n}, 999));
${wLines}
    vector<int> key(${n}, 999);
    bool inMst[${n}];
    key[${start}] = 0;
    for (int step = 0; step < n; ++step) {
        int u = -1;
        for (int i = 0; i < n; ++i) {
            if (!inMst[i] && (u == -1 || key[i] < key[u])) u = i;
        }
        if (u == -1 || key[u] >= 999) break;
        inMst[u] = true;
        visit(u);
        for (int v : adj[u]) {
            if (!inMst[v] && w[u][v] < key[v]) {
                key[v] = w[u][v];
            }
        }
    }
    return 0;
}
`;
    }

    if (algoId === "kruskal") {
        const { n, edges, idMap } = formatGraphSetup(context.graph || {
            nodes: [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
            edges: [
                { from: 0, to: 1, weight: 2 }, { from: 0, to: 2, weight: 5 },
                { from: 1, to: 2, weight: 2 }, { from: 1, to: 3, weight: 2 },
                { from: 2, to: 3, weight: 1 }, { from: 3, to: 4, weight: 3 },
            ],
        });
        const sorted = edges
            .filter((e) => idMap.has(e.from) && idMap.has(e.to))
            .map((e) => ({ u: idMap.get(e.from), v: idMap.get(e.to), w: e.weight ?? 1 }))
            .sort((a, b) => a.w - b.w);
        const eu = sorted.map((e) => e.u).join(", ");
        const ev = sorted.map((e) => e.v).join(", ");
        const ew = sorted.map((e) => e.w).join(", ");
        return `// @algviz draw: parent
#include <bits/stdc++.h>
using namespace std;

int findRoot(vector<int>& parent, int x) {
    while (parent[x] != x) x = parent[x];
    return x;
}

int main() {
    int n = ${n};
    vector<int> parent(${n});
    for (int i = 0; i < n; ++i) parent[i] = i;
    vector<int> eu = {${eu || "0"}};
    vector<int> ev = {${ev || "0"}};
    vector<int> ew = {${ew || "1"}};
    int total = 0;
    for (int i = 0; i < (int)eu.size(); ++i) {
        int ru = findRoot(parent, eu[i]);
        int rv = findRoot(parent, ev[i]);
        if (ru != rv) {
            parent[ru] = rv;
            total += ew[i];
        }
    }
    return 0;
}
`;
    }

    return null;
}

// 5 个高频算法实时编辑模板：0-1 背包、LCS、快速排序、单调栈、堆排序（堆树视图）
export const LIVE_PRESETS = [
    {
        id: "knapsack",
        label: "0-1 背包（二维 DP）",
        view: "table",
        source: `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> wt = {2, 3, 4, 5};
    vector<int> val = {3, 4, 5, 8};
    int n = (int)wt.size();
    int W = 7;
    vector<vector<int>> dp(n + 1, vector<int>(W + 1, 0));
    for (int i = 1; i <= n; ++i) {
        for (int w = 1; w <= W; ++w) {
            dp[i][w] = dp[i - 1][w];
            if (w >= wt[i - 1]) {
                int take = dp[i - 1][w - wt[i - 1]] + val[i - 1];
                if (take > dp[i][w]) dp[i][w] = take;
            }
        }
    }
    cout << dp[n][W] << "\n";
    return 0;
}
`,
    },
    {
        id: "lcs",
        label: "最长公共子序列 LCS（二维 DP）",
        view: "table",
        source: `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> a = {1, 3, 4, 1, 2};
    vector<int> b = {3, 4, 1, 2, 1};
    int n = (int)a.size();
    int m = (int)b.size();
    vector<vector<int>> dp(n + 1, vector<int>(m + 1, 0));
    for (int i = 1; i <= n; ++i) {
        for (int j = 1; j <= m; ++j) {
            if (a[i - 1] == b[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1] + 1;
            } else {
                dp[i][j] = dp[i - 1][j] > dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
            }
        }
    }
    cout << dp[n][m] << "\n";
    return 0;
}
`,
    },
    {
        id: "quicksort",
        label: "快速排序（递归调用树）",
        view: "calltree",
        source: `// @algviz draw: arr
#include <bits/stdc++.h>
using namespace std;

int partitionArr(vector<int>& arr, int lo, int hi) {
    int pivot = arr[hi];
    int i = lo;
    for (int j = lo; j < hi; ++j) {
        if (arr[j] < pivot) {
            swap(arr[i], arr[j]);
            ++i;
        }
    }
    swap(arr[i], arr[hi]);
    return i;
}

void quickSort(vector<int>& arr, int lo, int hi) {
    if (lo >= hi) return;
    int p = partitionArr(arr, lo, hi);
    quickSort(arr, lo, p - 1);
    quickSort(arr, p + 1, hi);
}

int main() {
    vector<int> arr = {7, 2, 9, 4, 1, 6, 3, 5};
    quickSort(arr, 0, (int)arr.size() - 1);
    return 0;
}
`,
    },
    {
        id: "monostack",
        label: "单调栈（下一个更大元素）",
        view: "array",
        source: `// @algviz draw: arr
#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {2, 1, 5, 3, 6, 4, 8, 7};
    int n = (int)arr.size();
    vector<int> ans(n, -1);
    stack<int> st;
    for (int i = 0; i < n; ++i) {
        while (!st.empty() && arr[st.top()] < arr[i]) {
            ans[st.top()] = arr[i];
            st.pop();
        }
        st.push(i);
    }
    return 0;
}
`,
    },
    {
        id: "heapsort",
        label: "堆排序（堆树视图）",
        view: "tree",
        source: `// @algviz tree: arr
#include <bits/stdc++.h>
using namespace std;

void siftDown(vector<int>& arr, int n, int i) {
    while (true) {
        int l = 2 * i + 1;
        int r = 2 * i + 2;
        int best = i;
        if (l < n && arr[l] > arr[best]) best = l;
        if (r < n && arr[r] > arr[best]) best = r;
        if (best == i) break;
        swap(arr[i], arr[best]);
        i = best;
    }
}

int main() {
    vector<int> arr = {4, 10, 3, 5, 1, 8, 7};
    int n = (int)arr.size();
    for (int i = n / 2 - 1; i >= 0; --i) {
        siftDown(arr, n, i);
    }
    for (int end = n - 1; end > 0; --end) {
        swap(arr[0], arr[end]);
        siftDown(arr, end, 0);
    }
    return 0;
}
`,
    },
];
