/**
 * 在浏览器里解释用户写的 C++，并收成可以播放的步骤。
 * Fluxa 没有 queue / stack，运行前会补成 vector 实现；编辑器里的行号用 userLine 映射回去，所以不变。
 * 画布改图能写回源码的，只有 vector<vector<int>> adj(n) 配连续的 addEdge。
 * 这里不决定要不要播放。调用方传 autoplay，编辑器重编译时传的是 false。
 */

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

export const QUEUE_BFS_SOURCE = `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}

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

export const STACK_DFS_SOURCE = `#include <bits/stdc++.h>
using namespace std;

void visit(int u) {
    int seen = u;
}

void addEdge(vector<vector<int>>& adj, int u, int v) {
    adj[u].push_back(v);
    adj[v].push_back(u);
}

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
    vector<vector<int>> adj(7);
    bool visited[7];
    addEdge(adj, 0, 1);
    addEdge(adj, 0, 2);
    addEdge(adj, 1, 3);
    addEdge(adj, 1, 4);
    addEdge(adj, 2, 5);
    addEdge(adj, 2, 6);
    dfs(adj, visited, 0);
    return 0;
}
`;

export const RECURSION_SOURCE = `#include <bits/stdc++.h>
using namespace std;

int fib(int n) {
    if (n <= 1) return n;
    int a = fib(n - 1);
    int b = fib(n - 2);
    return a + b;
}

int main() {
    vector<int> ans;
    for (int i = 0; i <= 5; ++i) {
        ans.push_back(fib(i));
    }
    return 0;
}
`;

const CONTAINER_PRELUDE = [
    "void __av_qpush(vector<int>& q, int x) { q.push_back(x); }",
    "int __av_qfront(vector<int>& q) { return (int)q[0]; }",
    "int __av_qback(vector<int>& q) { return (int)q.back(); }",
    "void __av_qpop(vector<int>& q) {",
    "    int n = (int)q.size();",
    "    for (int i = 1; i < n; ++i) q[i - 1] = q[i];",
    "    q.pop_back();",
    "}",
    "bool __av_qempty(vector<int>& q) { return q.empty(); }",
    "void __av_spush(vector<int>& s, int x) { s.push_back(x); }",
    "int __av_stop(vector<int>& s) { return (int)s.back(); }",
    "void __av_spop(vector<int>& s) { s.pop_back(); }",
    "bool __av_sempty(vector<int>& s) { return s.empty(); }",
    "void __av_pqpush(vector<int>& h, int x) {",
    "    h.push_back(x);",
    "    int i = (int)h.size() - 1;",
    "    while (i > 0) {",
    "        int p = (i - 1) / 2;",
    "        if (h[p] < h[i]) { swap(h[p], h[i]); i = p; }",
    "        else break;",
    "    }",
    "}",
    "int __av_pqtop(vector<int>& h) { return (int)h[0]; }",
    "void __av_pqpop(vector<int>& h) {",
    "    if (h.empty()) return;",
    "    if ((int)h.size() == 1) { h.pop_back(); return; }",
    "    h[0] = h.back();",
    "    h.pop_back();",
    "    int n = (int)h.size();",
    "    int i = 0;",
    "    while (true) {",
    "        int l = 2 * i + 1;",
    "        int r = 2 * i + 2;",
    "        int best = i;",
    "        if (l < n && h[l] > h[best]) best = l;",
    "        if (r < n && h[r] > h[best]) best = r;",
    "        if (best == i) break;",
    "        swap(h[i], h[best]);",
    "        i = best;",
    "    }",
    "}",
    "bool __av_pqempty(vector<int>& h) { return h.empty(); }",
    "void __av_pqminpush(vector<int>& h, int x) {",
    "    h.push_back(x);",
    "    int i = (int)h.size() - 1;",
    "    while (i > 0) {",
    "        int p = (i - 1) / 2;",
    "        if (h[p] > h[i]) { swap(h[p], h[i]); i = p; }",
    "        else break;",
    "    }",
    "}",
    "int __av_pqmintop(vector<int>& h) { return (int)h[0]; }",
    "void __av_pqminpop(vector<int>& h) {",
    "    if (h.empty()) return;",
    "    if ((int)h.size() == 1) { h.pop_back(); return; }",
    "    h[0] = h.back();",
    "    h.pop_back();",
    "    int n = (int)h.size();",
    "    int i = 0;",
    "    while (true) {",
    "        int l = 2 * i + 1;",
    "        int r = 2 * i + 2;",
    "        int best = i;",
    "        if (l < n && h[l] < h[best]) best = l;",
    "        if (r < n && h[r] < h[best]) best = r;",
    "        if (best == i) break;",
    "        swap(h[i], h[best]);",
    "        i = best;",
    "    }",
    "}",
    "bool __av_pqminempty(vector<int>& h) { return h.empty(); }",
].join("\n");

export class LiveCodeError extends Error {
    constructor(message, line = 1, column = 1) {
        super(message);
        this.name = "LiveCodeError";
        this.line = line;
        this.column = column;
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

function readIndex(expr, state) {
    const text = String(expr || "").trim();
    if (/^-?\d+$/.test(text)) return Number(text);
    const valueOf = (token) => {
        if (/^-?\d+$/.test(token)) return Number(token);
        const variable = varsOf(state).find((item) => item.name === token && item.kind === "int");
        return variable ? Number(variable.value) : null;
    };
    if (/^[A-Za-z_]\w*$/.test(text)) return valueOf(text);
    const binary = text.match(/^([A-Za-z_]\w*)\s*([+-])\s*([A-Za-z_]\w*|\d+)$/);
    if (!binary) return null;
    const left = valueOf(binary[1]);
    const right = valueOf(binary[3]);
    if (left == null || right == null) return null;
    return binary[2] === "+" ? left + right : left - right;
}

function rowsChanged(next, previous) {
    if (next === previous) return false;
    if (!next || !previous || next.length !== previous.length) return true;
    for (let row = 0; row < next.length; row += 1) {
        const left = next[row];
        const right = previous[row];
        if (left.length !== right.length) return true;
        for (let column = 0; column < left.length; column += 1) {
            if (left[column] !== right[column]) return true;
        }
    }
    return false;
}

function readMatrix(state, name) {
    const variable = varsOf(state).find((item) => item.name === name && item.kind === "vector");
    if (!variable) return null;
    const match = /#(\d+)/.exec(variable.value);
    if (!match) return null;
    const byRef = new Map(state.arrays.map((item) => [item.ref, item]));
    const outer = byRef.get(Number(match[1]));
    if (!outer || !String(outer.elementType).includes("vector")) return null;
    return outer.values.map((value) => {
        const innerMatch = /#(\d+)/.exec(String(value));
        if (!innerMatch) return [];
        const inner = byRef.get(Number(innerMatch[1]));
        if (!inner) return [];
        return inner.values.map((cell) => Number(cell));
    });
}

function matrixFocus(sourceLines, line, state, name) {
    const text = sourceLines[line - 1] || "";
    const pattern = new RegExp(`\\b${name}\\s*\\[\\s*([^\\]]+)\\]\\s*\\[\\s*([^\\]]+)\\]`, "g");
    const cells = [];
    for (const match of text.matchAll(pattern)) {
        const row = readIndex(match[1], state);
        const column = readIndex(match[2], state);
        if (row == null || column == null) continue;
        cells.push([row, column]);
    }
    return cells;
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

// 词法级屏蔽注释与字符串/字符字面量（保留换行与字符偏移），避免正则误伤注释或字符串里的代码片段。
export function maskNonCode(source) {
    const text = String(source || "");
    const out = new Array(text.length);
    let mode = "code";
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        const next = text[i + 1];
        if (mode === "line") {
            if (ch === "\n") {
                mode = "code";
                out[i] = "\n";
            } else {
                out[i] = " ";
            }
            continue;
        }
        if (mode === "block") {
            if (ch === "*" && next === "/") {
                out[i] = " ";
                out[i + 1] = " ";
                i += 1;
                mode = "code";
            } else {
                out[i] = ch === "\n" ? "\n" : " ";
            }
            continue;
        }
        if (mode === "string" || mode === "char") {
            if (ch === "\\" && i + 1 < text.length) {
                out[i] = " ";
                out[i + 1] = next === "\n" ? "\n" : " ";
                i += 1;
                continue;
            }
            out[i] = ch === "\n" ? "\n" : " ";
            if ((mode === "string" && ch === "\"") || (mode === "char" && ch === "'")) {
                mode = "code";
            }
            continue;
        }
        if (ch === "/" && next === "/") {
            mode = "line";
            out[i] = " ";
            out[i + 1] = " ";
            i += 1;
            continue;
        }
        if (ch === "/" && next === "*") {
            mode = "block";
            out[i] = " ";
            out[i + 1] = " ";
            i += 1;
            continue;
        }
        if (ch === "\"") {
            mode = "string";
            out[i] = " ";
            continue;
        }
        if (ch === "'") {
            mode = "char";
            out[i] = " ";
            continue;
        }
        out[i] = ch;
    }
    return out.join("");
}

export function drawSpecFromSource(source) {
    const text = String(source || "");
    const explicit = text.match(/@algviz\s+draw:\s*([A-Za-z_]\w*)/);
    const treeHint = text.match(/@algviz\s+tree:\s*([A-Za-z_]\w*)/);
    const names = [];
    const seen = new Set();
    for (const match of text.matchAll(/vector\s*<\s*int\s*>\s+([A-Za-z_]\w*)/g)) {
        if (seen.has(match[1])) continue;
        seen.add(match[1]);
        names.push(match[1]);
    }
    const indexed = names
        .map((name) => ({
            name,
            hits: (text.match(new RegExp(`\\b${name}\\s*\\[`, "g")) || []).length,
        }))
        .sort((left, right) => right.hits - left.hits);
    const requestedTree = treeHint && names.includes(treeHint[1]) ? treeHint[1] : "";
    const requested = explicit && names.includes(explicit[1]) ? explicit[1] : "";
    const name = requestedTree || requested || indexed.find((item) => item.hits > 0)?.name || names[0] || "";
    return { name, names, values: name ? readInitializer(text, name) : [], tree: Boolean(treeHint) };
}

export function matrixNamesFromSource(source) {
    const text = String(source || "");
    const names = [];
    for (const match of text.matchAll(/vector\s*<\s*vector\s*<\s*int\s*>\s*>\s+([A-Za-z_]\w*)/g)) {
        if (new RegExp(`\\b${match[1]}\\s*\\[[^\\]]+\\]\\s*\\[`).test(text)) names.push(match[1]);
    }
    return [...new Set(names)];
}

export function braceIssue(source) {
    const text = String(source || "");
    let depth = 0;
    let line = 1;
    let column = 1;
    let mode = "code";
    let closedLine = 0;
    let initDepth = 0;
    let lastCode = "";
    let lineStarted = false;
    const opens = [];
    for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        const next = text[index + 1];
        if (char === "\n") {
            line += 1;
            column = 1;
            lineStarted = false;
            if (mode === "line") mode = "code";
            continue;
        }
        if (mode === "line") {
            column += 1;
            continue;
        }
        if (mode === "block") {
            if (char === "*" && next === "/") {
                mode = "code";
                index += 1;
                column += 2;
            } else column += 1;
            continue;
        }
        if (mode === "string" || mode === "char") {
            if (char === "\\") {
                index += 1;
                column += 2;
                continue;
            }
            if ((mode === "string" && char === "\"") || (mode === "char" && char === "'")) mode = "code";
            column += 1;
            continue;
        }
        if (char === "/" && next === "/") {
            mode = "line";
            index += 1;
            column += 2;
            continue;
        }
        if (char === "/" && next === "*") {
            mode = "block";
            index += 1;
            column += 2;
            continue;
        }
        if (char === "\"") {
            mode = "string";
            column += 1;
            continue;
        }
        if (char === "'") {
            mode = "char";
            column += 1;
            continue;
        }
        if (initDepth > 0) {
            if (char === "{") initDepth += 1;
            else if (char === "}") initDepth -= 1;
            column += 1;
            continue;
        }
        if (!lineStarted && !/\s/.test(char)) {
            lineStarted = true;
            if (depth === 0 && closedLine && column > 1) {
                return {
                    line: closedLine,
                    column: 1,
                    message: "这个右大括号把函数提前结束了。上面的 for 如果要包住后面几行，要先写左大括号。",
                };
            }
        }
        if (char === "{") {
            if (lastCode === "=") {
                initDepth = 1;
            } else {
                depth += 1;
                opens.push(line);
                closedLine = 0;
            }
        } else if (char === "}") {
            if (depth === 0) {
                return { line, column, message: "这里多了一个右大括号。" };
            }
            depth -= 1;
            opens.pop();
            if (depth === 0) closedLine = line;
        }
        if (!/\s/.test(char)) lastCode = char;
        column += 1;
    }
    if (depth > 0) {
        return { line: opens[opens.length - 1] || 1, column: 1, message: "这里的左大括号还没有配对的右大括号。" };
    }
    return null;
}

export function adjustMissingSemicolon(source, line, column, message) {
    if (!/expected ';'|应该有分号/.test(message || "")) return { line, column };
    const lines = String(source || "").split("\n");
    const current = lines[line - 1] || "";
    const before = current.slice(0, Math.max(0, (column || 1) - 1));
    if (before.trim()) return { line, column };
    let previous = line - 1;
    while (previous > 0 && !(lines[previous - 1] || "").trim()) previous -= 1;
    if (previous < 1 || previous === line) return { line, column };
    return { line: previous, column: 1 };
}

function boolMasks(state) {
    const masks = new Map();
    for (const variable of varsOf(state)) {
        const match = /<(?:array|vector)#(\d+)>/.exec(String(variable.value ?? ""));
        if (!match) continue;
        const ref = Number(match[1]);
        if (masks.has(ref)) continue;
        const store = state.arrays?.find((item) => item.ref === ref);
        if (!store || store.elementType !== "bool") continue;
        masks.set(ref, store.values.map((value) => value === true || value === "true"));
    }
    return masks;
}

function turnedOnNodes(before, after) {
    const ids = [];
    for (const [ref, values] of after) {
        const previous = before.get(ref) || [];
        values.forEach((flag, index) => {
            if (flag && !previous[index] && !ids.includes(index)) ids.push(index);
        });
    }
    return ids;
}

function readInitializer(source, name) {
    const match = source.match(new RegExp(`\\b${name}\\s*(?:=\\s*)?\\{([^}]*)\\}`));
    if (!match) return [];
    const parts = match[1].split(",").map((item) => item.trim()).filter(Boolean);
    if (parts.some((item) => !/^-?\d+$/.test(item))) return [];
    return parts.map((item) => Number(item));
}

function indicesOnLine(sourceLines, line, state, name) {
    const text = sourceLines[line - 1] || "";
    if (!name) return [];
    const found = [];
    const pattern = new RegExp(`\\b${name}\\s*\\[\\s*([A-Za-z_]\\w*|\\d+)\\s*\\]`, "g");
    for (const match of text.matchAll(pattern)) {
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
    const masked = maskNonCode(source);
    const edges = [];
    const pattern = /addEdge\s*\(\s*(?:[^,)]+,\s*)?(\d+)\s*,\s*(\d+)\s*\)/g;
    for (const match of masked.matchAll(pattern)) {
        edges.push({ from: Number(match[1]), to: Number(match[2]), weight: 1 });
    }
    let count = 0;
    const sized = masked.match(/vector\s*<\s*vector\s*<\s*int\s*>\s*>\s+(\w+)\s*\(\s*(\d+)\s*\)/);
    const adjName = sized ? sized[1] : "";
    if (sized) count = Number(sized[2]);
    // 兼容直接写 adj[u].push_back(v) 建图（无 addEdge 时）
    if (!edges.length && adjName) {
        const seen = new Set();
        const pushRe = new RegExp(`\\b${adjName}\\s*\\[\\s*(\\d+)\\s*\\]\\s*\\.\\s*push_back\\s*\\(\\s*(\\d+)\\s*\\)`, "g");
        for (const match of masked.matchAll(pushRe)) {
            const u = Number(match[1]);
            const v = Number(match[2]);
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({ from: u, to: v, weight: 1 });
        }
    }
    for (const edge of edges) count = Math.max(count, edge.from + 1, edge.to + 1);
    if (!count && /\bvisit\s*\(/.test(masked)) count = 7;
    let startId = 0;
    const start = masked.match(/\b(?:bfs|dfs)\s*\(\s*\w+\s*,\s*\w+\s*,\s*(\d+)\s*\)/);
    if (start) startId = Number(start[1]);
    return { count, edges, startId };
}

function findParen(maskedText, openIndex) {
    let depth = 0;
    for (let index = openIndex; index < maskedText.length; index += 1) {
        if (maskedText[index] === "(") depth += 1;
        else if (maskedText[index] === ")") {
            depth -= 1;
            if (depth === 0) return index;
        }
    }
    return -1;
}

function renderContainerCall(kind, method, name, args) {
    const prefix = kind === "stack" ? "s" : kind === "pq_max" ? "pq" : kind === "pq_min" ? "pqmin" : "q";
    if (method === "push") return `__av_${prefix}push(${name}, ${args})`;
    if (kind === "queue" && method === "front") return `__av_qfront(${name})`;
    if (kind === "queue" && method === "back") return `__av_qback(${name})`;
    if ((kind === "stack" || kind === "pq_max" || kind === "pq_min") && method === "top") return `__av_${prefix}top(${name})`;
    if (method === "pop") return `__av_${prefix}pop(${name})`;
    if (method === "empty") return `__av_${prefix}empty(${name})`;
    return null;
}

export function userLine(fluxaLine, insertAt, offset) {
    const line = Number(fluxaLine) || 1;
    if (!offset) return line;
    if (line <= insertAt) return line;
    if (line <= insertAt + offset) return 0;
    return line - offset;
}

// 词法安全地把 queue<int> / stack<int> / priority_queue<int> 换成 vector，并在 include 后面插入辅助函数。
// 跳过 // 注释、/* */ 块注释与字符串/字符字面量；offset 是插进去的行数。
export function prepareFluxaSource(source) {
    const raw = String(source || "");
    const maskedDecl = maskNonCode(raw);
    const kinds = new Map();
    const pqMinRe = /(?:std\s*::\s*)?priority_queue\s*<\s*(int|long\s+long)\s*,\s*(?:std\s*::\s*)?vector\s*<\s*(?:int|long\s+long)\s*>\s*,\s*(?:std\s*::\s*)?greater\s*<\s*(?:int|long\s+long)?\s*>\s*>\s*(&?)\s*([A-Za-z_]\w*)/g;
    const pqMaxRe = /(?:std\s*::\s*)?priority_queue\s*<\s*(int|long\s+long)\s*>\s*(&?)\s*([A-Za-z_]\w*)/g;
    const qsRe = /(?<![A-Za-z0-9_])(?:std\s*::\s*)?(queue|stack)\s*<\s*(int|long\s+long)\s*>\s*(&?)\s*([A-Za-z_]\w*)/g;
    const allDecls = [];
    for (const m of maskedDecl.matchAll(pqMinRe)) {
        allDecls.push({ index: m.index, length: m[0].length, kind: "pq_min", elemType: m[1], ref: m[2], name: m[3] });
    }
    for (const m of maskedDecl.matchAll(pqMaxRe)) {
        allDecls.push({ index: m.index, length: m[0].length, kind: "pq_max", elemType: m[1], ref: m[2], name: m[3] });
    }
    for (const m of maskedDecl.matchAll(qsRe)) {
        allDecls.push({ index: m.index, length: m[0].length, kind: m[1], elemType: m[2], ref: m[3], name: m[4] });
    }
    allDecls.sort((a, b) => a.index - b.index);
    if (!allDecls.length) {
        return { source: raw, kinds, insertAt: 0, offset: 0 };
    }
    let declared = raw;
    for (let i = allDecls.length - 1; i >= 0; i -= 1) {
        const d = allDecls[i];
        kinds.set(d.name, d.kind);
        const replacement = `vector<${d.elemType}>${d.ref ? "&" : ""} ${d.name}`;
        declared = declared.slice(0, d.index) + replacement + declared.slice(d.index + d.length);
    }
    const names = [...kinds.keys()].map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    let rewritten = declared;
    for (let guard = 0; guard < 1000; guard += 1) {
        const masked = maskNonCode(rewritten);
        const call = new RegExp(`\\b(${names})\\s*\\.\\s*(push|pop|front|back|top|empty)\\s*\\(`, "g");
        const matches = [...masked.matchAll(call)];
        if (!matches.length) break;
        const match = matches[matches.length - 1];
        const close = findParen(masked, match.index + match[0].length - 1);
        if (close < 0) break;
        const args = rewritten.slice(match.index + match[0].length, close);
        const rendered = renderContainerCall(kinds.get(match[1]), match[2], match[1], args);
        if (!rendered) break;
        rewritten = rewritten.slice(0, match.index) + rendered + rewritten.slice(close + 1);
    }
    const lines = rewritten.split("\n");
    let insertAt = 0;
    for (let index = 0; index < lines.length; index += 1) {
        if (/^\s*#include\b/.test(lines[index]) || /^\s*using\s+namespace\b/.test(lines[index])) insertAt = index + 1;
    }
    const prelude = CONTAINER_PRELUDE.split("\n");
    lines.splice(insertAt, 0, ...prelude);
    return { source: lines.join("\n"), kinds, insertAt, offset: prelude.length };
}

function activeUserLine(state, prepared) {
    const frames = state.callStack || [];
    for (let index = frames.length - 1; index >= 0; index -= 1) {
        if (String(frames[index].functionName || "").startsWith("__av_")) continue;
        const mapped = userLine(frames[index].line, prepared.insertAt, prepared.offset);
        if (mapped > 0) return mapped;
    }
    return userLine(state.currentLine, prepared.insertAt, prepared.offset);
}

// 写不回去就返回 reason，调用方会丢掉坐标缓存，避免画面和代码各记一套节点。
export function syncGraphSource(source, graph) {
    const decl = /vector\s*<\s*vector\s*<\s*int\s*>\s*>\s+(\w+)\s*\(\s*(\d+)\s*\)/.exec(source);
    if (!decl) {
        return { ok: false, reason: "代码里没有 vector<vector<int>> adj(n) 这种写法，画布改动写不回去。" };
    }
    const ids = graph.nodes.map((node) => node.id).sort((left, right) => left - right);
    if (ids.some((id, index) => id !== index)) {
        return { ok: false, reason: "节点编号不连续，没法写回邻接表。" };
    }
    const name = decl[1];
    const size = ids.length;
    let next = source.replace(decl[0], `vector<vector<int>> ${name}(${size})`);
    next = next.replace(/bool\s+visited\s*\[\s*\d+\s*\]/, `bool visited[${Math.max(size, 1)}]`);
    const edgeRe = new RegExp(`addEdge\\s*\\(\\s*${name}\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*\\)\\s*;`, "g");
    const found = [...next.matchAll(edgeRe)];
    const indent = found.length
        ? (next.slice(0, found[0].index).match(/(?:^|\n)([ \t]*)$/)?.[1] || "    ")
        : "    ";
    const block = graph.edges.map((edge) => `${indent}addEdge(${name}, ${edge.from}, ${edge.to});`).join("\n");
    if (found.length) {
        for (let index = 1; index < found.length; index += 1) {
            const between = next.slice(found[index - 1].index + found[index - 1][0].length, found[index].index);
            if (!/^\s*$/.test(between)) {
                return { ok: false, reason: "addEdge 调用中间夹了别的语句，没法安全地写回。" };
            }
        }
        const start = found[0].index;
        const last = found[found.length - 1];
        next = next.slice(0, start) + block + next.slice(last.index + last[0].length);
    } else if (block) {
        const at = next.indexOf(`vector<vector<int>> ${name}(${size})`);
        const lineEnd = next.indexOf("\n", at);
        const insertAt = lineEnd === -1 ? next.length : lineEnd + 1;
        next = `${next.slice(0, insertAt)}${block}\n${next.slice(insertAt)}`;
    }
    if (graph.startId != null) {
        const startRe = new RegExp(`\\b(bfs|dfs)\\s*\\(\\s*${name}\\s*,\\s*visited\\s*,\\s*\\d+\\s*\\)`);
        next = next.replace(startRe, (_full, fn) => `${fn}(${name}, visited, ${graph.startId})`);
    }
    return { ok: true, source: next };
}

// 把画布上拖动/修改后的数组值写回 C++ 源码中的 vector<int> name = { ... } 初始化列表
export function syncArraySource(source, name, values) {
    const raw = String(source || "");
    const targetName = String(name || "").trim();
    if (!targetName || !Array.isArray(values) || !values.length) {
        return { ok: false, reason: "没有可写回的数组数据。" };
    }
    const masked = maskNonCode(raw);
    const escaped = targetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(vector\\s*<\\s*(?:int|long\\s+long)\\s*>\\s+${escaped}\\s*(?:=\\s*)?)\\{([^}]*)\\}`);
    const match = re.exec(masked);
    if (!match) {
        return { ok: false, reason: `代码里没有 vector<int> ${targetName} = {...} 这种初始化写法，没法直接写回。` };
    }
    const start = match.index + match[1].length;
    const end = match.index + match[0].length;
    const formatted = `{${values.map((v) => Math.round(Number(v) || 0)).join(", ")}}`;
    return { ok: true, source: raw.slice(0, start) + formatted + raw.slice(end) };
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

export function canvasMode({ algoId, algoKind, liveKind }) {
    if (algoId === "live" && liveKind === "table") return "table";
    if (algoId === "live" && liveKind === "graph") return "graph";
    if (algoKind === "graph") return "graph";
    return "array";
}

export function previewTable(ops, name = "") {
    let best = null;
    let bestCells = 0;
    for (const step of ops || []) {
        const rows = step.table?.rows;
        if (!rows?.length) continue;
        const cells = rows.reduce((sum, row) => sum + row.length, 0);
        if (cells > bestCells) {
            best = step.table;
            bestCells = cells;
        }
    }
    if (!best || bestCells === 0) return null;
    return {
        name: best.name || name,
        rows: best.rows.map((row) => row.map(() => 0)),
        focus: [],
    };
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
        startId: spec.startId ?? 0,
    };
}

function expandRef(state, refText) {
    const match = /^<(?:vector|array)#(\d+)>$/.exec(refText);
    if (!match) return refText;
    const store = state.arrays.find((item) => item.ref === Number(match[1]));
    if (!store) return refText;
    return `[${store.values.join(", ")}]`;
}

function resolveValue(state, value) {
    return String(value).replace(/<(?:vector|array)#\d+>/g, (ref) => expandRef(state, ref));
}

function snapshotVars(state) {
    const locals = [];
    const seen = new Set();
    const scopes = state.localVars || [];
    const top = state.callStack?.at(-1)?.functionName || "";
    const usable = top.startsWith("__av_") ? scopes.slice(0, Math.max(0, scopes.length - 1)) : scopes;
    for (const scope of usable) {
        for (const item of scope.vars || []) {
            if (!item?.name || item.name.startsWith("__av_") || seen.has(item.name)) continue;
            seen.add(item.name);
            locals.push({ name: item.name, value: resolveValue(state, item.value) });
        }
    }
    const globals = [];
    for (const item of state.globalVars || []) {
        if (!item?.name || item.name.startsWith("__av_") || seen.has(item.name)) continue;
        globals.push({ name: item.name, value: resolveValue(state, item.value) });
    }
    return { locals, globals };
}

export function parseMapValue(text) {
    const raw = String(text || "").trim();
    if (!raw.startsWith("{") || !raw.endsWith("}")) return [];
    const inner = raw.slice(1, -1).trim();
    if (!inner) return [];
    const entries = [];
    for (const part of inner.split(",")) {
        const colon = part.indexOf(":");
        if (colon < 0) continue;
        const key = part.slice(0, colon).trim();
        const value = part.slice(colon + 1).trim();
        if (key) entries.push({ key, value });
    }
    return entries;
}

function readMaps(state) {
    const list = [];
    const seen = new Set();
    for (const item of varsOf(state)) {
        if (!item?.name || item.name.startsWith("__av_") || item.kind !== "map" || seen.has(item.name)) continue;
        seen.add(item.name);
        const entries = parseMapValue(item.value);
        list.push({
            name: item.name,
            kind: "map",
            entries,
            values: entries.map((e) => `${e.key}:${e.value}`),
        });
    }
    return list;
}

function readStructures(state, kinds) {
    const list = [];
    for (const [name, kind] of kinds) {
        const values = readNamedVector(state, name);
        if (!values) continue;
        list.push({ name, kind, values });
    }
    for (const mp of readMaps(state)) {
        list.push(mp);
    }
    return list;
}

// 先查花括号，再解释。同一步停太久会当成死循环停下来，不把页面卡住。
export function runLiveCode(source, stdin = "") {
    const braces = braceIssue(source);
    if (braces) throw new LiveCodeError(braces.message, braces.line, braces.column);
    const prepared = prepareFluxaSource(source);
    const compiled = compile(prepared.source);
    const mapLine = (line) => {
        const user = userLine(line, prepared.insertAt, prepared.offset);
        return user > 0 ? user : 1;
    };
    if (!compiled.ok) {
        const error = compiled.errors[0] || { line: 1, message: "这段代码没法编译" };
        const adjusted = adjustMissingSemicolon(source, mapLine(error.line || 1), error.col || 1, error.message);
        throw new LiveCodeError(translate(error.message), adjusted.line, adjusted.column);
    }

    const session = new DebugSession(prepared.source, String(stdin || ""));
    const lines = source.split("\n");
    const draw = drawSpecFromSource(source);
    const tableNames = matrixNamesFromSource(source);
    const tableName = tableNames[0] || "";
    const initialValues = draw.values.slice();
    const ops = [];
    const seenVisits = [];
    let previousArr = initialValues.slice();
    let finalArr = previousArr.slice();
    let pendingSwap = null;
    let astSteps = 0;
    let stale = 0;
    let lastKey = "";
    let lastUserLine = 1;
    let cachedRows = null;
    let tableSerial = 0;
    const maskedSource = maskNonCode(source);
    const graphSpecPreview = graphSpecFromSource(source);
    const graphSource = /\bvoid\s+visit\s*\(/.test(maskedSource)
        || /\baddEdge\s*\(/.test(maskedSource)
        || (graphSpecPreview.edges.length > 0 && graphSpecPreview.count > 0);
    const kind = tableName ? "table" : graphSource ? "graph" : "array";
    const trackVisited = graphSource && !tableName;
    let previousMasks = trackVisited ? boolMasks(session.getState()) : new Map();
    const initialVars = snapshotVars(session.getState());
    const callTreeNodes = [];
    const activeCallFrames = [];
    const lineHits = {};
    const prevMapEntries = new Map();

    function syncCallTree(state, stepIndex) {
        const frames = (state.callStack || [])
            .map((frame) => frame?.functionName)
            .filter((name) => name && !name.startsWith("__av_"));
        // 忽略最顶层 main，只记录被调用函数（递归/子函数）
        const userFrames = frames[0] === "main" ? frames.slice(1) : frames;
        while (activeCallFrames.length > userFrames.length) {
            const popped = activeCallFrames.pop();
            if (popped && popped.exitedAt < 0) popped.exitedAt = stepIndex;
        }
        // 检查栈顶函数是否发生变化（同层替换，例如先调用 f() 再调用 g()）
        if (
            activeCallFrames.length === userFrames.length &&
            activeCallFrames.length > 0 &&
            activeCallFrames[activeCallFrames.length - 1].fn !== userFrames[userFrames.length - 1]
        ) {
            const popped = activeCallFrames.pop();
            if (popped && popped.exitedAt < 0) popped.exitedAt = stepIndex;
        }
        while (activeCallFrames.length < userFrames.length) {
            const depth = activeCallFrames.length;
            const fn = userFrames[depth];
            const parentId = depth > 0 ? activeCallFrames[depth - 1].id : -1;
            const topScope = (state.localVars || []).at(-1)?.vars || [];
            const args = topScope
                .filter((v) => v?.name && !v.name.startsWith("__av_") && v.kind !== "vector" && v.kind !== "array")
                .slice(0, 3)
                .map((v) => `${v.name}=${v.value}`)
                .join(", ");
            const node = {
                id: callTreeNodes.length,
                parentId,
                depth,
                fn,
                args,
                enteredAt: stepIndex,
                exitedAt: -1,
            };
            callTreeNodes.push(node);
            activeCallFrames.push(node);
        }
        return activeCallFrames.length ? activeCallFrames[activeCallFrames.length - 1].id : -1;
    }

    // 对连续未变化的快照按引用共享，避免大步数轨迹在内存中产生上万份重复深拷贝
    let prevVarsKey = "";
    let prevVarsObj = initialVars;
    let prevStackKey = "";
    let prevStackObj = [];
    let prevStructKey = "";
    let prevStructObj = [];
    let prevBarsKey = "";
    let prevBarsObj = null;

    function finish(op, state, arr) {
        const nextVars = snapshotVars(state);
        const varsKey = JSON.stringify(nextVars);
        if (varsKey === prevVarsKey) {
            op.vars = prevVarsObj;
        } else {
            prevVarsKey = varsKey;
            prevVarsObj = nextVars;
            op.vars = nextVars;
        }

        const nextStack = (state.callStack || [])
            .map((frame) => frame?.functionName)
            .filter((name) => name && !name.startsWith("__av_"));
        const stackKey = nextStack.join("|");
        if (stackKey === prevStackKey) {
            op.stack = prevStackObj;
        } else {
            prevStackKey = stackKey;
            prevStackObj = nextStack;
            op.stack = nextStack;
        }

        const structures = readStructures(state, prepared.kinds);
        for (const s of structures) {
            if (s.kind !== "map") continue;
            const prev = prevMapEntries.get(s.name) || new Map();
            let activeKey = "";
            for (const entry of s.entries || []) {
                if (!prev.has(entry.key) || prev.get(entry.key) !== entry.value) {
                    activeKey = entry.key;
                }
            }
            s.activeKey = activeKey;
            prevMapEntries.set(s.name, new Map((s.entries || []).map((e) => [e.key, e.value])));
        }
        for (const name of draw.names) {
            if (name === draw.name) continue;
            const values = readNamedVector(state, name);
            if (values) structures.push({ name, kind: "vector", values });
        }
        const structKey = structures.map((s) => `${s.kind}:${s.name}:${s.activeKey || ""}:${s.values.join(",")}`).join(";");
        if (structKey === prevStructKey) {
            op.structures = prevStructObj;
        } else {
            prevStructKey = structKey;
            prevStructObj = structures;
            op.structures = structures;
        }

        if (arr) {
            const barsKey = arr.join(",");
            if (barsKey === prevBarsKey && prevBarsObj) {
                op.bars = prevBarsObj;
            } else {
                prevBarsKey = barsKey;
                prevBarsObj = arr.slice();
                op.bars = prevBarsObj;
            }
        }
        if (tableName && cachedRows) {
            op.table = {
                name: tableName,
                rows: cachedRows,
                focus: matrixFocus(lines, lastUserLine, state, tableName),
            };
        }
        op.activeCallId = syncCallTree(state, ops.length + 1);
        const hitLine = (op.codeLine ?? 0) + 1;
        if (hitLine > 0) lineHits[hitLine] = (lineHits[hitLine] || 0) + 1;
        ops.push(op);
    }

    let stopReason = "";
    const observe = (state) => {
        astSteps += 1;
        if (state.status === "error") {
            stopReason = "error";
            return "pause";
        }
        const arr = draw.name ? readNamedVector(state, draw.name) : null;
        const visit = visitArgument(state);
        const structures = readStructures(state, prepared.kinds);
        const structKey = structures.map((item) => `${item.name}:${item.values.join(",")}`).join(";");
        const user = activeUserLine(state, prepared);
        if (user > 0) lastUserLine = user;
        const masks = trackVisited ? boolMasks(state) : new Map();
        const marked = trackVisited ? turnedOnNodes(previousMasks, masks) : [];
        previousMasks = masks;
        const maskKey = trackVisited
            ? [...masks.values()].map((values) => values.map((flag) => (flag ? "1" : "0")).join("")).join(";")
            : "";
        if (tableName) {
            const rows = readMatrix(state, tableName);
            if (rows && rowsChanged(rows, cachedRows)) {
                tableSerial += 1;
                cachedRows = rows;
            }
        }
        const key = `${user}|${arr ? arr.join(",") : ""}|${visit ?? ""}|${structKey}|${maskKey}|${tableSerial}|${state.status}`;
        if (key === lastKey) {
            stale += 1;
            if (stale >= MAX_STALE_STEPS) {
                stopReason = "stale";
                return "pause";
            }
            return;
        }
        stale = 0;
        lastKey = key;
        const codeLine = Math.max(0, lastUserLine - 1);
        const freshVisited = marked.filter((id) => !seenVisits.includes(id));
        if (freshVisited.length) {
            for (const id of freshVisited) {
                seenVisits.push(id);
                finish({
                    type: "VisitNode",
                    cur: id,
                    next: -1,
                    codeLine,
                    duration: 0.4,
                    value: 0,
                    role: "visit",
                }, state, arr);
            }
        } else if (visit != null && !seenVisits.includes(visit)) {
            seenVisits.push(visit);
            finish({
                type: "VisitNode",
                cur: visit,
                next: -1,
                codeLine,
                duration: 0.4,
                value: 0,
                role: "visit",
            }, state, arr);
        } else if (arr) {
            finalArr = arr.slice();
            const swapping = /\bswap\s*\(/.test(lines[lastUserLine - 1] || "");
            const pair = swapping ? swappedPair(previousArr, arr) : null;
            const changed = previousArr
                .map((value, index) => (value === arr[index] ? -1 : index))
                .filter((index) => index >= 0);
            if (pair) {
                pendingSwap = null;
                finish({
                    type: "Swap",
                    cur: pair[0],
                    next: pair[1],
                    codeLine,
                    duration: 0.42,
                    value: 0,
                }, state, arr);
            } else if (pendingSwap && changed.length === 1 && changed[0] === pendingSwap.donor && arr[pendingSwap.donor] === pendingSwap.displaced) {
                finish({
                    type: "Swap",
                    cur: pendingSwap.index,
                    next: pendingSwap.donor,
                    codeLine,
                    duration: 0.42,
                    value: 0,
                }, state, arr);
                pendingSwap = null;
            } else if (changed.length === 1) {
                const index = changed[0];
                const donor = swapping
                    ? previousArr.findIndex((value, cursor) => cursor !== index && value === arr[index])
                    : -1;
                if (donor >= 0) {
                    pendingSwap = { index, donor, displaced: previousArr[index] };
                } else {
                    pendingSwap = null;
                    finish({
                        type: "Assign",
                        cur: index,
                        next: -1,
                        codeLine,
                        duration: 0.28,
                        value: arr[index],
                    }, state, arr);
                }
            } else if (changed.length > 0) {
                pendingSwap = null;
                changed.forEach((index) => {
                    finish({
                        type: "Assign",
                        cur: index,
                        next: -1,
                        codeLine,
                        duration: 0.28,
                        value: arr[index],
                    }, state, arr);
                });
            } else {
                const indices = indicesOnLine(lines, lastUserLine, state, draw.name);
                if (indices.length >= 2) {
                    finish({
                        type: "Compare",
                        cur: indices[0],
                        next: indices[1],
                        codeLine,
                        duration: 0.28,
                        value: 0,
                    }, state, arr);
                } else {
                    finish({
                        type: "Trace",
                        cur: indices[0] ?? -1,
                        next: -1,
                        codeLine,
                        duration: 0.14,
                        value: 0,
                    }, state, arr);
                }
            }
            previousArr = arr.slice();
        } else {
            finish({
                type: "Trace",
                cur: -1,
                next: -1,
                codeLine,
                duration: 0.14,
                value: 0,
            }, state, arr);
        }
    };
    const traced = session.traceStatements(observe, MAX_AST_STEPS);
    if (!stopReason && traced.state.status === "done") observe(traced.state);
    if (stopReason === "error" || traced.state.status === "error") {
        const state = traced.state;
        const line = state.error?.line || state.currentLine || 1;
        throw new LiveCodeError(
            translate(state.error?.summary || state.error?.message || "运行出错"),
            mapLine(line),
            state.error?.column || state.error?.col || 1,
        );
    }
    if (stopReason === "stale" || traced.limited || traced.state.status !== "done") {
        throw new LiveCodeError(
            stopReason === "stale"
                ? "同一步停太久，多半是死循环，已经停下来。"
                : "执行步数超过上限，多半是死循环，已经停下来。",
            lastUserLine,
        );
    }

    const spec = graphSpecFromSource(source);
    const resolvedKind = kind === "table" ? "table" : kind === "graph" && spec.count > 0 ? "graph" : "array";
    return {
        ops,
        kind: resolvedKind,
        values: initialValues.length ? initialValues : finalArr,
        drawName: draw.name,
        drawNames: draw.names,
        finalArr,
        graph: kind === "graph" ? layoutGraph(spec) : null,
        visits: seenVisits,
        initialVars,
        stdout: traced.state.output?.stdout || "",
        callTree: callTreeNodes.map((node) => ({
            ...node,
            exitedAt: node.exitedAt < 0 ? ops.length : node.exitedAt,
        })),
        lineHits,
        treeView: Boolean(draw.tree),
    };
}
