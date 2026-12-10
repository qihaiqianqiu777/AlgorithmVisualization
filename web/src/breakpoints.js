/**
 * 断点、条件表达式、监视，以及步过 / 步出该停在哪一步。
 * 条件只认从假变真的边沿，避免「i >= 0」这种一直成立的式子每一步都停。
 * 页面上的停下逻辑在 frame.js，这里是不碰 DOM 的判断。
 */

export const BREAK_CLEAR = -1;

export function considerBreakpoint({ live, breakpoints, breakArmed, stepIndex, codeLine, conditionHit }) {
    if (!live) return { stop: false, breakArmed };
    const line = (codeLine ?? -1) + 1;
    const lineHit = line >= 1 && breakpoints.has(line);
    if (!lineHit && !conditionHit) return { stop: false, breakArmed: BREAK_CLEAR };
    if (breakArmed === stepIndex) return { stop: false, breakArmed };
    const message = lineHit
        ? `停在第 ${line} 行的断点。`
        : "条件成立，先停在这里。";
    return { stop: true, breakArmed: stepIndex, message, line };
}

function parseLiteral(text) {
    const value = String(text ?? "").trim();
    if (value === "true") return true;
    if (value === "false") return false;
    if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
    if (value.startsWith("[") && value.endsWith("]")) {
        const body = value.slice(1, -1).trim();
        if (!body) return [];
        return body.split(",").map((item) => parseLiteral(item.trim()));
    }
    return value;
}

export function lookupVar(name, vars) {
    const items = [...(vars?.locals || []), ...(vars?.globals || [])];
    const found = items.find((item) => item.name === name);
    if (!found) return undefined;
    return parseLiteral(found.value);
}

function tokenize(source) {
    const tokens = [];
    const pattern = /\s+|&&|\|\||==|!=|<=|>=|[<>()[\]]|[A-Za-z_]\w*|-?\d+(?:\.\d+)?/y;
    let cursor = 0;
    while (cursor < source.length) {
        pattern.lastIndex = cursor;
        const match = pattern.exec(source);
        if (!match || match.index !== cursor) return null;
        if (!/^\s+$/.test(match[0])) tokens.push(match[0]);
        cursor = pattern.lastIndex;
    }
    return tokens;
}

function compileExpression(source) {
    const text = String(source || "").trim();
    if (!text) return { ok: true, empty: true, test: () => false };
    const tokens = tokenize(text);
    if (!tokens) return { ok: false, error: "这个条件写不了" };
    let index = 0;
    const peek = () => tokens[index];
    const take = () => tokens[index++];
    function parseOr() {
        let left = parseAnd();
        while (peek() === "||") {
            take();
            const right = parseAnd();
            const own = left;
            left = (vars) => Boolean(own(vars) || right(vars));
        }
        return left;
    }
    function parseAnd() {
        let left = parseCmp();
        while (peek() === "&&") {
            take();
            const right = parseCmp();
            const own = left;
            left = (vars) => Boolean(own(vars) && right(vars));
        }
        return left;
    }
    function parseCmp() {
        const left = parseUnary();
        const op = peek();
        if (!["==", "!=", "<", ">", "<=", ">="].includes(op)) return left;
        take();
        const right = parseUnary();
        return (vars) => compare(op, left(vars), right(vars));
    }
    function parseUnary() {
        if (peek() === "!") {
            take();
            const inner = parseUnary();
            return (vars) => !inner(vars);
        }
        return parsePrimary();
    }
    function parsePrimary() {
        const token = take();
        if (token == null) throw new Error("条件不完整");
        if (token === "(") {
            const inner = parseOr();
            if (take() !== ")") throw new Error("少了右括号");
            return inner;
        }
        if (token === "true") return () => true;
        if (token === "false") return () => false;
        if (/^-?\d/.test(token)) {
            const number = Number(token);
            return () => number;
        }
        if (!/^[A-Za-z_]/.test(token)) throw new Error("这里不是变量");
        const indexes = [];
        while (peek() === "[") {
            take();
            const indexOf = parseOr();
            if (take() !== "]") throw new Error("少了右中括号");
            indexes.push(indexOf);
        }
        return (vars) => {
            let value = lookupVar(token, vars);
            for (const indexOf of indexes) {
                const key = indexOf(vars);
                value = Array.isArray(value) ? value[key] : undefined;
            }
            return value;
        };
    }
    try {
        const test = parseOr();
        if (index !== tokens.length) return { ok: false, error: "条件后面还有认不出的内容" };
        return { ok: true, empty: false, test };
    } catch (error) {
        return { ok: false, error: error.message || "这个条件写不了" };
    }
}

function compare(op, left, right) {
    if (op === "==") return left === right;
    if (op === "!=") return left !== right;
    if (typeof left !== "number" || typeof right !== "number") return false;
    if (op === "<") return left < right;
    if (op === ">") return left > right;
    if (op === "<=") return left <= right;
    return left >= right;
}

const compiled = new Map();

export function conditionMatches(expression, vars) {
    const key = String(expression || "").trim();
    if (!key) return false;
    let program = compiled.get(key);
    if (!program) {
        program = compileExpression(key);
        compiled.set(key, program);
    }
    if (!program.ok || program.empty) return false;
    try {
        return Boolean(program.test(vars || {}));
    } catch {
        return false;
    }
}

export function conditionError(expression) {
    const key = String(expression || "").trim();
    if (!key) return "";
    let program = compiled.get(key);
    if (!program) {
        program = compileExpression(key);
        compiled.set(key, program);
    }
    return program.ok ? "" : program.error;
}

// wasTrue 是上一步的结果。这一步成立、上一步不成立，才算边沿。
export function conditionEdge(expression, wasTrue, vars) {
    return conditionMatches(expression, vars) && !wasTrue;
}

export function evaluateExpression(expression, vars) {
    const key = String(expression || "").trim();
    if (!key) return { ok: true, empty: true, value: "" };
    let program = compiled.get(key);
    if (!program) {
        program = compileExpression(key);
        compiled.set(key, program);
    }
    if (!program.ok || program.empty) return { ok: false, error: program.error || "这个式子写不了" };
    try {
        return { ok: true, value: program.test(vars || {}) };
    } catch {
        return { ok: false, error: "算不出来" };
    }
}

export function advanceHit({ counter, threshold, logOnly, armed, stepIndex }) {
    if (armed === stepIndex) return { stop: false, counter, armed, log: false };
    const next = counter + 1;
    const need = Math.max(1, Number(threshold) || 1);
    if (logOnly) return { stop: false, counter: next, armed, log: true };
    if (next < need) return { stop: false, counter: next, armed: BREAK_CLEAR, log: false };
    return { stop: true, counter: next, armed: stepIndex, log: false };
}

// over 停在调用深度回到当前这一层的地方；out 停在深度变浅的地方。into 就是下一步。
export function cursorAfter(ops, cursor, mode) {
    const list = ops || [];
    const here = Math.max(0, Math.min(cursor, list.length));
    if (here >= list.length) return list.length;
    if (mode === "into") return here + 1;
    const depth = (list[here - 1]?.stack || list[here]?.stack || []).length;
    if (mode === "over") {
        for (let index = here; index < list.length; index += 1) {
            const nextDepth = (list[index].stack || []).length;
            if (index === here && nextDepth <= depth) return here + 1;
            if (index > here && nextDepth <= depth) return index;
        }
        return list.length;
    }
    if (mode === "out") {
        for (let index = here; index < list.length; index += 1) {
            if ((list[index].stack || []).length < depth) return index;
        }
        return list.length;
    }
    return here + 1;
}
