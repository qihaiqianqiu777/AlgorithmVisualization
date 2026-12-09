import { DebugSession, compile } from "../vendor/fluxa-webcp.js";

export const MAX_AST_STEPS = 80000;
export const MAX_STALE_STEPS = 4000;

export const BUBBLE_SOURCE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> arr = {5, 1, 4, 2, 8, 3};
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

export const BFS_SOURCE = `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}

void bfs(vector<vector<int>>& adj, bool visited[], int start) {
    vector<int> q;
    q.push_back(start);
    visited[start] = true;
    int head = 0;
    while (head < (int)q.size()) {
        int current = q[head];
        ++head;
        visit(current);
        for (int neighbor : adj[current]) {
            if (!visited[neighbor]) {
                visited[neighbor] = true;
                q.push_back(neighbor);
            }
        }
    }
}

int main() {
    vector<vector<int>> adj(7);
    bool visited[7];
    addEdge(adj, 0, 1);
    addEdge(adj, 0, 2);
    addEdge(adj, 1, 3);
    addEdge(adj, 1, 4);
    addEdge(adj, 2, 5);
    addEdge(adj, 2, 6);
    bfs(adj, visited, 0);
    return 0;
}
`;

export class LiveCodeError extends Error {
    constructor(message, line = 1) {
        super(message);
        this.name = "LiveCodeError";
        this.line = line;
    }
}

const TRANSLATIONS = [
    [/expected ';'/, "这里应该有分号"],
    [/was not declared/, "这个名字还没有声明"],
    [/expected expression/, "这里应该是一个表达式"],
    [/expected type/, "这里的类型写得不对"],
    [/too many arguments/, "参数太多"],
    [/too few arguments/, "参数不够"],
    [/out of range/, "下标超出范围"],
    [/division by zero/, "除数不能是 0"],
    [/not supported/, "这种写法目前不支持"],
];

function translate(message) {
    for (const [pattern, text] of TRANSLATIONS) {
        if (pattern.test(message)) return text;
    }
    return message;
}

function varsOf(state) {
    return [
        ...state.globalVars,
        ...state.localVars.flatMap((scope) => scope.vars),
    ];
}

function readNamedVector(state, name) {
    const variable = varsOf(state).find((item) => item.name === name && (item.kind === "vector" || item.kind === "array"));
    if (!variable) return null;
    const match = /#(\d+)/.exec(variable.value);
    if (!match) return null;
    const store = state.arrays.find((item) => item.ref === Number(match[1]));
    if (!store) return null;
    return store.values.map((value) => Number(value));
}

function visitArgument(state) {
    if (state.callStack.at(-1)?.functionName !== "visit") return null;
    const parameter = varsOf(state).find((item) => item.name === "u" && item.kind === "int");
    if (!parameter) return null;
    const value = Number(parameter.value);
    return Number.isFinite(value) ? value : null;
}

function indicesOnLine(sourceLines, line, state) {
    const text = sourceLines[line - 1] || "";
    const found = [];
    for (const match of text.matchAll(/arr\s*\[\s*([A-Za-z_]\w*|\d+)\s*\]/g)) {
        if (/^\d+$/.test(match[1])) {
            found.push(Number(match[1]));
            continue;
        }
        const variable = varsOf(state).find((item) => item.name === match[1] && item.kind === "int");
        if (variable) found.push(Number(variable.value));
    }
    return found;
}

function swappedPair(before, after) {
    if (!before || !after || before.length !== after.length) return null;
    const changed = [];
    for (let index = 0; index < before.length; index += 1) {
        if (before[index] !== after[index]) changed.push(index);
    }
    if (changed.length !== 2) return null;
    const [left, right] = changed;
    if (before[left] === after[right] && before[right] === after[left]) return [left, right];
    return null;
}

export function graphSpecFromSource(source) {
    const edges = [];
    const pattern = /addEdge\s*\(\s*(?:[^,)]+,\s*)?(\d+)\s*,\s*(\d+)\s*\)/g;
    for (const match of source.matchAll(pattern)) {
        edges.push({ from: Number(match[1]), to: Number(match[2]), weight: 1 });
    }
    let count = 0;
    const sized = source.match(/vector\s*<\s*vector\s*<\s*int\s*>\s*>\s+\w+\s*\(\s*(\d+)\s*\)/);
    if (sized) count = Number(sized[1]);
    for (const edge of edges) count = Math.max(count, edge.from + 1, edge.to + 1);
    if (!count && /\bvisit\s*\(/.test(source)) count = 7;
    return { count, edges };
}

function presetPosition(id, count) {
    const preset = [
        [0.5, 0.16],
        [0.24, 0.44],
        [0.76, 0.44],
        [0.1, 0.76],
        [0.34, 0.78],
        [0.66, 0.78],
        [0.9, 0.74],
    ];
    if (id < preset.length && count <= preset.length) return { x: preset[id][0], y: preset[id][1] };
    const angle = -Math.PI / 2 + (Math.PI * 2 * id) / Math.max(count, 1);
    return { x: 0.5 + Math.cos(angle) * 0.34, y: 0.5 + Math.sin(angle) * 0.34 };
}

export function layoutGraph(spec) {
    const nodes = [];
    for (let id = 0; id < spec.count; id += 1) {
        nodes.push({ id, ...presetPosition(id, spec.count) });
    }
    return {
        nodes,
        edges: spec.edges,
        directed: false,
        weighted: false,
        nextId: spec.count,
        startId: 0,
    };
}

function initialArray(source) {
    const match = source.match(/arr\s*(?:=\s*)?\{([^}]*)\}/);
    if (!match) return [];
    const parts = match[1].split(",").map((item) => item.trim());
    if (parts.some((item) => !/^-?\d+$/.test(item))) return [];
    return parts.map((item) => Number(item));
}

export function runLiveCode(source) {
    const compiled = compile(source);
    if (!compiled.ok) {
        const error = compiled.errors[0] || { line: 1, message: "这段代码没法编译" };
        throw new LiveCodeError(translate(error.message), error.line || 1);
    }

    const session = new DebugSession(source);
    const lines = source.split("\n");
    const ops = [];
    const seenVisits = [];
    let previousArr = initialArray(source);
    let finalArr = previousArr.slice();
    let pendingSwap = null;
    let astSteps = 0;
    let stale = 0;
    let lastKey = "";
    const kind = /\bvoid\s+visit\s*\(/.test(source) ? "graph" : "array";

    while (astSteps < MAX_AST_STEPS) {
        const state = session.stepInto();
        astSteps += 1;
        if (state.status === "error") {
            const line = state.error?.line || state.currentLine || 1;
            throw new LiveCodeError(translate(state.error?.summary || state.error?.message || "运行出错"), line);
        }

        const arr = readNamedVector(state, "arr");
        const visit = visitArgument(state);
        const key = `${state.currentLine}|${arr ? arr.join(",") : ""}|${visit ?? ""}|${state.status}`;
        if (key === lastKey) {
            stale += 1;
            if (stale >= MAX_STALE_STEPS) {
                throw new LiveCodeError("同一步停太久，多半是死循环，已经停下来。", state.currentLine || 1);
            }
        } else {
            stale = 0;
            lastKey = key;
            const codeLine = Math.max(0, (state.currentLine || 1) - 1);
            if (visit != null && !seenVisits.includes(visit)) {
                seenVisits.push(visit);
                ops.push({
                    type: "VisitNode",
                    cur: visit,
                    next: -1,
                    codeLine,
                    duration: 0.4,
                    value: 0,
                    role: "visit",
                });
            } else if (arr) {
                finalArr = arr.slice();
                const pair = swappedPair(previousArr, arr);
                const changed = previousArr
                    .map((value, index) => (value === arr[index] ? -1 : index))
                    .filter((index) => index >= 0);
                if (pair) {
                    pendingSwap = null;
                    ops.push({
                        type: "Swap",
                        cur: pair[0],
                        next: pair[1],
                        codeLine,
                        duration: 0.42,
                        value: 0,
                    });
                } else if (pendingSwap && changed.length === 1 && changed[0] === pendingSwap.donor && arr[pendingSwap.donor] === pendingSwap.displaced) {
                    ops.push({
                        type: "Swap",
                        cur: pendingSwap.index,
                        next: pendingSwap.donor,
                        codeLine,
                        duration: 0.42,
                        value: 0,
                    });
                    pendingSwap = null;
                } else if (changed.length === 1) {
                    const index = changed[0];
                    const donor = previousArr.findIndex((value, cursor) => cursor !== index && value === arr[index]);
                    if (donor >= 0) {
                        pendingSwap = { index, donor, displaced: previousArr[index] };
                    } else {
                        pendingSwap = null;
                        ops.push({
                            type: "Assign",
                            cur: index,
                            next: -1,
                            codeLine,
                            duration: 0.28,
                            value: arr[index],
                        });
                    }
                } else if (changed.length > 0) {
                    pendingSwap = null;
                    changed.forEach((index) => {
                        ops.push({
                            type: "Assign",
                            cur: index,
                            next: -1,
                            codeLine,
                            duration: 0.28,
                            value: arr[index],
                        });
                    });
                } else {
                    const indices = indicesOnLine(lines, state.currentLine, state);
                    if (indices.length >= 2) {
                        ops.push({
                            type: "Compare",
                            cur: indices[0],
                            next: indices[1],
                            codeLine,
                            duration: 0.28,
                            value: 0,
                        });
                    } else {
                        ops.push({
                            type: "Trace",
                            cur: indices[0] ?? -1,
                            next: -1,
                            codeLine,
                            duration: 0.14,
                            value: 0,
                        });
                    }
                }
                previousArr = arr.slice();
            } else {
                ops.push({
                    type: "Trace",
                    cur: -1,
                    next: -1,
                    codeLine,
                    duration: 0.14,
                    value: 0,
                });
            }
        }

        if (state.status === "done") break;
    }

    if (session.getState().status !== "done") {
        throw new LiveCodeError("执行步数超过上限，多半是死循环，已经停下来。", session.getState().currentLine || 1);
    }

    const spec = graphSpecFromSource(source);
    return {
        ops,
        kind: kind === "graph" && spec.count > 0 ? "graph" : "array",
        values: initialArray(source),
        finalArr,
        graph: kind === "graph" ? layoutGraph(spec) : null,
        visits: seenVisits,
    };
}
