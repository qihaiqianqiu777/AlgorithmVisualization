/**
 * 浏览器里能跑的一小段 C++ 风格代码。
 * 不是完整的 C++：没有指针、类和自定义函数。
 * 步数有上限，死循环会停下来，不会把页面卡死。
 */

export const MAX_STEPS = 6000;

export const BUBBLE_SOURCE = `// n 是数组长度，arr 里是这一排柱子
for (int end = n - 1; end > 0; --end) {
    for (int i = 0; i < end; ++i) {
        if (arr[i] > arr[i + 1]) {
            swap(arr[i], arr[i + 1]);
        }
    }
}
`;

export const BFS_SOURCE = `// start 是起点，adj[u] 是 u 的邻居
// visited[u] 一开始都是 false，visit(u) 会把节点涂红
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
`;

export class LiveCodeError extends Error {
    constructor(message, line = 1) {
        super(message);
        this.name = "LiveCodeError";
        this.line = line;
    }
}

const KEYWORDS = new Set([
    "int", "bool", "if", "else", "for", "while", "true", "false",
    "break", "continue", "return", "const", "queue", "stack",
]);

function tokenize(source) {
    const tokens = [];
    let index = 0;
    let line = 1;
    let column = 1;

    function push(type, value, tokenLine, tokenColumn) {
        tokens.push({ type, value, line: tokenLine, column: tokenColumn });
    }

    while (index < source.length) {
        const ch = source[index];
        if (ch === "\n") {
            line += 1;
            column = 1;
            index += 1;
            continue;
        }
        if (ch === " " || ch === "\t" || ch === "\r") {
            column += 1;
            index += 1;
            continue;
        }
        if (ch === "/" && source[index + 1] === "/") {
            while (index < source.length && source[index] !== "\n") index += 1;
            continue;
        }
        if (ch === "/" && source[index + 1] === "*") {
            index += 2;
            column += 2;
            while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
                if (source[index] === "\n") {
                    line += 1;
                    column = 1;
                } else {
                    column += 1;
                }
                index += 1;
            }
            if (index >= source.length) throw new LiveCodeError("注释没有写完", line);
            index += 2;
            column += 2;
            continue;
        }

        const startLine = line;
        const startColumn = column;
        const two = source.slice(index, index + 2);
        if (["++", "--", "<=", ">=", "==", "!=", "&&", "||", "+=", "-=", "::"].includes(two)) {
            push("op", two, startLine, startColumn);
            index += 2;
            column += 2;
            continue;
        }
        if ("+-*/%<>=!&|(){}[];,:.".includes(ch)) {
            const type = "(){}[];,:.".includes(ch) ? "punct" : "op";
            push(type, ch, startLine, startColumn);
            index += 1;
            column += 1;
            continue;
        }
        if (ch >= "0" && ch <= "9") {
            let text = "";
            while (index < source.length && source[index] >= "0" && source[index] <= "9") {
                text += source[index];
                index += 1;
                column += 1;
            }
            push("num", Number(text), startLine, startColumn);
            continue;
        }
        if (/[A-Za-z_]/.test(ch)) {
            let text = "";
            while (index < source.length && /[A-Za-z0-9_]/.test(source[index])) {
                text += source[index];
                index += 1;
                column += 1;
            }
            push(KEYWORDS.has(text) ? "kw" : "id", text, startLine, startColumn);
            continue;
        }
        throw new LiveCodeError(`不认识这个字符「${ch}」`, startLine);
    }
    tokens.push({ type: "eof", value: "", line, column });
    return tokens;
}

class Parser {
    constructor(tokens) {
        this.tokens = tokens;
        this.index = 0;
    }

    peek(offset = 0) {
        return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)];
    }

    eat() {
        const token = this.peek();
        this.index += 1;
        return token;
    }

    fail(token, message) {
        throw new LiveCodeError(message, token.line);
    }

    expect(type, value, message) {
        const token = this.peek();
        if (token.type !== type || (value !== undefined && token.value !== value)) {
            this.fail(token, message || "这里的写法和支持的 C++ 子集对不上");
        }
        return this.eat();
    }

    parseProgram() {
        const body = [];
        while (this.peek().type !== "eof") body.push(this.parseStatement());
        return body;
    }

    isDeclStart(offset = 0) {
        const token = this.peek(offset);
        if (token.value === "const") return this.isDeclStart(offset + 1);
        return token.type === "kw" && ["int", "bool", "queue", "stack"].includes(token.value);
    }

    parseStatement() {
        const token = this.peek();
        if (token.value === "{") return this.parseBlock();
        if (token.value === "if") return this.parseIf();
        if (token.value === "while") return this.parseWhile();
        if (token.value === "for") return this.parseFor();
        if (token.value === "break" || token.value === "continue") {
            this.eat();
            this.expect("punct", ";", `第 ${token.line} 行：${token.value} 后面要有分号`);
            return { kind: token.value, line: token.line };
        }
        if (token.value === "return") {
            this.eat();
            let value = null;
            if (this.peek().value !== ";") value = this.parseExpression();
            this.expect("punct", ";", `第 ${token.line} 行：return 后面要有分号`);
            return { kind: "return", value, line: token.line };
        }
        if (token.value === "const") this.eat();
        if (this.isDeclStart()) return this.parseDeclaration();
        const expr = this.parseExpression();
        this.expect("punct", ";", `第 ${token.line} 行：这条语句缺少分号`);
        return { kind: "expr", expr, line: token.line };
    }

    parseBlock() {
        const token = this.expect("punct", "{", "这里应该是左大括号");
        const body = [];
        while (this.peek().value !== "}" && this.peek().type !== "eof") body.push(this.parseStatement());
        this.expect("punct", "}", `第 ${token.line} 行：大括号没有闭合`);
        return { kind: "block", body, line: token.line };
    }

    parseIf() {
        const token = this.eat();
        this.expect("punct", "(", `第 ${token.line} 行：if 后面要有圆括号`);
        const test = this.parseExpression();
        this.expect("punct", ")", `第 ${token.line} 行：if 的圆括号没有闭合`);
        const then = this.parseStatement();
        let alt = null;
        if (this.peek().value === "else") {
            this.eat();
            alt = this.parseStatement();
        }
        return { kind: "if", test, then, alt, line: token.line };
    }

    parseWhile() {
        const token = this.eat();
        this.expect("punct", "(", `第 ${token.line} 行：while 后面要有圆括号`);
        const test = this.parseExpression();
        this.expect("punct", ")", `第 ${token.line} 行：while 的圆括号没有闭合`);
        return { kind: "while", test, body: this.parseStatement(), line: token.line };
    }

    parseFor() {
        const token = this.eat();
        this.expect("punct", "(", `第 ${token.line} 行：for 后面要有圆括号`);
        if (this.isRangeFor()) {
            const typeToken = this.eat();
            const name = this.expect("id", undefined, `第 ${token.line} 行：for 里要有循环变量名`).value;
            this.expect("punct", ":", `第 ${token.line} 行：范围 for 要写成 for (int x : ...)`) ;
            const list = this.parseExpression();
            this.expect("punct", ")", `第 ${token.line} 行：for 的圆括号没有闭合`);
            return {
                kind: "forRange",
                type: typeToken.value,
                name,
                list,
                body: this.parseStatement(),
                line: token.line,
            };
        }
        let init = null;
        if (this.peek().value !== ";") {
            init = this.isDeclStart()
                ? this.parseDeclaration()
                : { kind: "expr", expr: this.parseExpression(), line: this.peek().line };
            if (init.kind === "expr") this.expect("punct", ";", `第 ${token.line} 行：for 的初始化后面要有分号`);
        } else {
            this.eat();
        }
        let test = null;
        if (this.peek().value !== ";") test = this.parseExpression();
        this.expect("punct", ";", `第 ${token.line} 行：for 的条件后面要有分号`);
        let step = null;
        if (this.peek().value !== ")") step = this.parseExpression();
        this.expect("punct", ")", `第 ${token.line} 行：for 的圆括号没有闭合`);
        return { kind: "for", init, test, step, body: this.parseStatement(), line: token.line };
    }

    isRangeFor() {
        let offset = 0;
        if (this.peek(offset).value === "const") offset += 1;
        const type = this.peek(offset);
        const name = this.peek(offset + 1);
        const colon = this.peek(offset + 2);
        return ["int", "bool"].includes(type.value) && name.type === "id" && colon.value === ":";
    }

    parseDeclaration() {
        const token = this.peek();
        let type = this.eat().value;
        if (type === "queue" || type === "stack") {
            const open = this.peek();
            if (open.value !== "<") this.fail(open, `第 ${token.line} 行：${type} 要写成 ${type}<int>`);
            this.eat();
            const inner = this.peek();
            if (inner.value !== "int") this.fail(inner, `第 ${inner.line} 行：目前只支持 ${type}<int>`);
            this.eat();
            const close = this.peek();
            if (close.value !== ">") this.fail(close, `第 ${token.line} 行：${type}<int> 少了右尖括号`);
            this.eat();
        }
        const nameToken = this.expect("id", undefined, `第 ${token.line} 行：声明变量时少了名字`);
        let init = null;
        if (this.peek().value === "=") {
            this.eat();
            init = this.parseExpression();
        }
        this.expect("punct", ";", `第 ${token.line} 行：声明后面要有分号`);
        return { kind: "decl", type, name: nameToken.value, init, line: token.line };
    }

    parseExpression() {
        return this.parseAssign();
    }

    parseAssign() {
        const left = this.parseOr();
        if (["=", "+=", "-="].includes(this.peek().value)) {
            const op = this.eat().value;
            const right = this.parseAssign();
            return { kind: "assign", op, left, right, line: left.line };
        }
        return left;
    }

    parseOr() { return this.parseBinary(this.parseAnd, ["||"]); }
    parseAnd() { return this.parseBinary(this.parseEq, ["&&"]); }
    parseEq() { return this.parseBinary(this.parseRel, ["==", "!="]); }
    parseRel() { return this.parseBinary(this.parseAdd, ["<", ">", "<=", ">="]); }
    parseAdd() { return this.parseBinary(this.parseMul, ["+", "-"]); }
    parseMul() { return this.parseBinary(this.parseUnary, ["*", "/", "%"]); }

    parseBinary(next, operators) {
        let left = next.call(this);
        while (operators.includes(this.peek().value)) {
            const op = this.eat().value;
            const right = next.call(this);
            left = { kind: "binary", op, left, right, line: left.line };
        }
        return left;
    }

    parseUnary() {
        if (["!", "-", "++", "--"].includes(this.peek().value)) {
            const token = this.eat();
            const target = this.parseUnary();
            return { kind: "unary", op: token.value, target, line: token.line };
        }
        return this.parsePostfix();
    }

    parsePostfix() {
        let expr = this.parsePrimary();
        while (true) {
            if (this.peek().value === "[") {
                this.eat();
                const index = this.parseExpression();
                this.expect("punct", "]", `第 ${expr.line} 行：下标的方括号没有闭合`);
                expr = { kind: "index", object: expr, index, line: expr.line };
            } else if (this.peek().value === "(") {
                this.eat();
                const args = [];
                if (this.peek().value !== ")") {
                    args.push(this.parseArg());
                    while (this.peek().value === ",") {
                        this.eat();
                        args.push(this.parseArg());
                    }
                }
                this.expect("punct", ")", `第 ${expr.line} 行：函数调用的圆括号没有闭合`);
                expr = { kind: "call", callee: expr, args, line: expr.line };
            } else if (this.peek().value === ".") {
                this.eat();
                const name = this.expect("id", undefined, `第 ${expr.line} 行：小数点后面要有名字`).value;
                expr = { kind: "member", object: expr, name, line: expr.line };
            } else if (this.peek().value === "::") {
                this.eat();
                const name = this.expect("id", undefined, `第 ${expr.line} 行：:: 后面要有名字`).value;
                expr = { kind: "qual", object: expr, name, line: expr.line };
            } else if (this.peek().value === "++" || this.peek().value === "--") {
                const op = this.eat().value;
                expr = { kind: "postfix", op, target: expr, line: expr.line };
            } else {
                break;
            }
        }
        return expr;
    }

    parseArg() {
        const expr = this.parseExpression();
        expr.lvalue = true;
        return expr;
    }

    parsePrimary() {
        const token = this.peek();
        if (token.type === "num") {
            this.eat();
            return { kind: "num", value: token.value, line: token.line };
        }
        if (token.value === "true" || token.value === "false") {
            this.eat();
            return { kind: "bool", value: token.value === "true", line: token.line };
        }
        if (token.type === "id") {
            this.eat();
            return { kind: "name", name: token.value, line: token.line };
        }
        if (token.value === "(") {
            this.eat();
            const expr = this.parseExpression();
            this.expect("punct", ")", `第 ${token.line} 行：圆括号没有闭合`);
            return expr;
        }
        this.fail(token, `第 ${token.line} 行：这里不是一个能计算的表达式`);
        return null;
    }
}

const BREAK = Symbol("break");
const CONTINUE = Symbol("continue");
const RETURN = Symbol("return");

class Machine {
    constructor(statements, options) {
        this.statements = statements;
        this.values = options.values.slice();
        this.adj = options.adj;
        this.nodeIds = options.nodeIds;
        this.ops = [];
        this.effects = [];
        this.count = 0;
        this.scopes = [new Map()];
        this.visited = new Map();
        this.scopes[0].set("n", this.values.length);
        this.scopes[0].set("start", options.startId);
        this.kind = options.kind;
    }

    fail(line, message) {
        throw new LiveCodeError(message, line);
    }

    tick(line) {
        this.count += 1;
        if (this.count > MAX_STEPS) {
            this.fail(line, `执行超过 ${MAX_STEPS} 步，多半是死循环，已经停下来。`);
        }
    }

    emit(line) {
        this.tick(line);
        const codeLine = Math.max(0, line - 1);
        if (this.effects.length === 0) {
            this.ops.push({ type: "Trace", cur: -1, next: -1, codeLine, duration: 0.16, value: 0 });
        } else {
            for (const effect of this.effects) {
                this.ops.push({
                    type: effect.type,
                    cur: effect.cur ?? -1,
                    next: effect.next ?? -1,
                    value: effect.value ?? 0,
                    codeLine,
                    duration: effect.type === "Swap" ? 0.4 : 0.28,
                    role: effect.role || "live",
                });
            }
            this.effects = [];
        }
    }

    pushScope() {
        this.scopes.push(new Map());
    }

    popScope() {
        this.scopes.pop();
    }

    scope() {
        return this.scopes[this.scopes.length - 1];
    }

    lookup(name, line) {
        for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
            if (this.scopes[index].has(name)) return this.scopes[index];
        }
        this.fail(line, `没有这个变量：${name}`);
        return null;
    }

    run() {
        try {
            this.execBlock(this.statements);
        } catch (error) {
            if (error === RETURN) return this.finish();
            throw error;
        }
        return this.finish();
    }

    finish() {
        return {
            ops: this.ops,
            kind: this.kind,
            values: this.values.slice(),
        };
    }

    execBlock(statements) {
        for (const statement of statements) this.exec(statement);
    }

    exec(statement) {
        if (statement.kind === "block") {
            this.pushScope();
            this.execBlock(statement.body);
            this.popScope();
            return;
        }
        if (statement.kind === "decl") {
            const value = statement.init ? this.eval(statement.init) : (statement.type === "bool" ? false : 0);
            let stored = value;
            if (statement.type === "queue") stored = { type: "queue", items: [] };
            if (statement.type === "stack") stored = { type: "stack", items: [] };
            if (statement.init && (statement.type === "queue" || statement.type === "stack")) {
                this.fail(statement.line, `${statement.type} 先声明出来，再用 push 放数据`);
            }
            this.scope().set(statement.name, stored);
            this.emit(statement.line);
            return;
        }
        if (statement.kind === "expr") {
            this.eval(statement.expr);
            this.emit(statement.line);
            return;
        }
        if (statement.kind === "if") {
            const value = this.eval(statement.test);
            this.emit(statement.line);
            if (this.truthy(value)) this.exec(statement.then);
            else if (statement.alt) this.exec(statement.alt);
            return;
        }
        if (statement.kind === "while") {
            while (true) {
                const value = this.eval(statement.test);
                this.emit(statement.line);
                if (!this.truthy(value)) break;
                try {
                    this.exec(statement.body);
                } catch (signal) {
                    if (signal === BREAK) break;
                    if (signal === CONTINUE) continue;
                    throw signal;
                }
            }
            return;
        }
        if (statement.kind === "for") {
            this.pushScope();
            if (statement.init) this.exec(statement.init);
            while (true) {
                let go = true;
                if (statement.test) go = this.truthy(this.eval(statement.test));
                this.emit(statement.line);
                if (!go) break;
                try {
                    this.exec(statement.body);
                } catch (signal) {
                    if (signal === BREAK) break;
                    if (signal !== CONTINUE) throw signal;
                }
                if (statement.step) {
                    this.eval(statement.step);
                    this.emit(statement.step.line || statement.line);
                }
            }
            this.popScope();
            return;
        }
        if (statement.kind === "forRange") {
            const list = this.eval(statement.list);
            if (!Array.isArray(list)) this.fail(statement.line, "范围 for 右边需要一组数，比如 adj[u]");
            this.pushScope();
            for (const item of list) {
                this.scope().set(statement.name, item);
                this.emit(statement.line);
                try {
                    this.exec(statement.body);
                } catch (signal) {
                    if (signal === BREAK) break;
                    if (signal === CONTINUE) continue;
                    throw signal;
                }
            }
            this.popScope();
            return;
        }
        if (statement.kind === "break") throw BREAK;
        if (statement.kind === "continue") throw CONTINUE;
        if (statement.kind === "return") {
            if (statement.value) this.eval(statement.value);
            this.emit(statement.line);
            throw RETURN;
        }
        this.fail(statement.line, "这条语句还不能执行");
    }

    truthy(value) {
        return value !== false && value !== 0 && value !== null;
    }

    eval(expr) {
        if (expr.kind === "num" || expr.kind === "bool") return expr.value;
        if (expr.kind === "name") {
            if (expr.name === "arr" || expr.name === "visited" || expr.name === "adj") return expr.name;
            const scope = this.lookup(expr.name, expr.line);
            return scope.get(expr.name);
        }
        if (expr.kind === "unary") {
            if (expr.op === "!") return !this.truthy(this.eval(expr.target));
            if (expr.op === "-") return -this.asNumber(this.eval(expr.target), expr.line);
            return this.updateLValue(expr.target, expr.op === "++" ? 1 : -1, expr.line, false);
        }
        if (expr.kind === "postfix") {
            return this.updateLValue(expr.target, expr.op === "++" ? 1 : -1, expr.line, true);
        }
        if (expr.kind === "binary") return this.evalBinary(expr);
        if (expr.kind === "assign") return this.assign(expr);
        if (expr.kind === "index") return this.readIndex(expr);
        if (expr.kind === "call") return this.call(expr);
        if (expr.kind === "member") return { memberOf: this.eval(expr.object), name: expr.name, line: expr.line };
        if (expr.kind === "qual") {
            const object = expr.object.kind === "name" ? expr.object.name : "";
            return `${object}::${expr.name}`;
        }
        this.fail(expr.line, "这个表达式还不能计算");
        return 0;
    }

    evalBinary(expr) {
        if (expr.op === "&&") {
            const left = this.eval(expr.left);
            return this.truthy(left) ? this.truthy(this.eval(expr.right)) : false;
        }
        if (expr.op === "||") {
            const left = this.eval(expr.left);
            return this.truthy(left) ? true : this.truthy(this.eval(expr.right));
        }
        const left = this.eval(expr.left);
        const right = this.eval(expr.right);
        if (["<", ">", "<=", ">=", "==", "!="].includes(expr.op)) {
            const leftIndex = this.arrayIndex(expr.left);
            const rightIndex = this.arrayIndex(expr.right);
            if (leftIndex != null && rightIndex != null) {
                this.effects.push({ type: "Compare", cur: leftIndex, next: rightIndex });
            }
        }
        const a = this.asNumber(left, expr.line);
        const b = this.asNumber(right, expr.line);
        if (expr.op === "+") return a + b;
        if (expr.op === "-") return a - b;
        if (expr.op === "*") return a * b;
        if (expr.op === "/") {
            if (b === 0) this.fail(expr.line, "除数不能是 0");
            return Math.trunc(a / b);
        }
        if (expr.op === "%") {
            if (b === 0) this.fail(expr.line, "不能对 0 取余");
            return a % b;
        }
        if (expr.op === "<") return a < b;
        if (expr.op === ">") return a > b;
        if (expr.op === "<=") return a <= b;
        if (expr.op === ">=") return a >= b;
        if (expr.op === "==") return a === b;
        if (expr.op === "!=") return a !== b;
        this.fail(expr.line, `还不支持运算符 ${expr.op}`);
        return 0;
    }

    arrayIndex(expr) {
        if (expr.kind === "index" && expr.object.kind === "name" && expr.object.name === "arr" && expr.index.kind === "num") {
            return expr.index.value;
        }
        if (expr.kind === "index" && expr.object.kind === "name" && expr.object.name === "arr") {
            return this.currentIndex.get(expr);
        }
        return null;
    }

    readIndex(expr) {
        const object = expr.object.kind === "name" ? expr.object.name : "";
        const index = this.asNumber(this.eval(expr.index), expr.line);
        if (object === "arr") {
            if (index < 0 || index >= this.values.length) {
                this.fail(expr.line, `下标 ${index} 超出数组范围，长度是 ${this.values.length}`);
            }
            this.currentIndex = this.currentIndex || new Map();
            this.currentIndex.set(expr, index);
            return this.values[index];
        }
        if (object === "visited") {
            if (this.kind !== "graph") this.fail(expr.line, "visited 用在图的示例里");
            return this.visited.get(index) === true;
        }
        if (object === "adj") {
            if (this.kind !== "graph") this.fail(expr.line, "adj 用在图的示例里。数组示例请用 arr[i]");
            return (this.adj.get(index) || []).slice();
        }
        this.fail(expr.line, "只有 arr、visited 和 adj 可以写下标");
        return 0;
    }

    assign(expr) {
        const value = this.asAssigned(this.eval(expr.right), expr.line);
        if (expr.op !== "=") {
            const current = this.asNumber(this.readLValue(expr.left), expr.line);
            const next = expr.op === "+=" ? current + value : current - value;
            this.writeLValue(expr.left, next, expr.line);
            return next;
        }
        this.writeLValue(expr.left, value, expr.line);
        return value;
    }

    asAssigned(value, line) {
        if (typeof value === "number" || typeof value === "boolean") return typeof value === "boolean" ? value : value;
        this.fail(line, "赋值的右边需要是整数或 true/false");
        return 0;
    }

    readLValue(expr) {
        if (expr.kind === "name") return this.lookup(expr.name, expr.line).get(expr.name);
        if (expr.kind === "index" && expr.object.name === "arr") {
            const index = this.asNumber(this.eval(expr.index), expr.line);
            return this.values[index];
        }
        if (expr.kind === "index" && expr.object.name === "visited") {
            const index = this.asNumber(this.eval(expr.index), expr.line);
            return this.visited.get(index) === true;
        }
        this.fail(expr.line, "这里不能被赋值");
        return 0;
    }

    writeLValue(expr, value, line) {
        if (expr.kind === "name") {
            this.lookup(expr.name, line).set(expr.name, value);
            return;
        }
        if (expr.kind === "index" && expr.object.kind === "name" && expr.object.name === "arr") {
            const index = this.asNumber(this.eval(expr.index), line);
            if (index < 0 || index >= this.values.length) this.fail(line, `下标 ${index} 超出数组范围`);
            this.values[index] = this.asNumber(value, line);
            this.effects.push({ type: "Assign", cur: index, value: this.values[index] });
            return;
        }
        if (expr.kind === "index" && expr.object.kind === "name" && expr.object.name === "visited") {
            if (this.kind !== "graph") this.fail(line, "visited 用在图的示例里");
            const index = this.asNumber(this.eval(expr.index), line);
            this.visited.set(index, value === true || value === 1);
            return;
        }
        this.fail(line, "这里不能被赋值");
    }

    updateLValue(expr, delta, line, postfix) {
        const current = this.asNumber(this.readLValue(expr), line);
        this.writeLValue(expr, current + delta, line);
        return postfix ? current : current + delta;
    }

    call(expr) {
        const name = this.callName(expr.callee);
        if (name === "swap" || name === "std::swap") {
            if (expr.args.length !== 2) this.fail(expr.line, "swap 需要两个 arr[下标]");
            const left = this.requireArraySlot(expr.args[0]);
            const right = this.requireArraySlot(expr.args[1]);
            const saved = this.values[left];
            this.values[left] = this.values[right];
            this.values[right] = saved;
            this.effects.push({ type: "Swap", cur: left, next: right });
            return 0;
        }
        if (name === "visit") {
            if (this.kind !== "graph") this.fail(expr.line, "visit 用在图的示例里");
            if (expr.args.length !== 1) this.fail(expr.line, "visit 需要一个节点编号");
            const id = this.asNumber(this.eval(expr.args[0]), expr.line);
            if (!this.nodeIds.includes(id)) this.fail(expr.line, `没有编号为 ${id} 的节点`);
            this.effects.push({ type: "VisitNode", cur: id, role: "visit" });
            return 0;
        }
        if (expr.callee.kind === "member") {
            const holder = expr.callee.memberOf ?? this.eval(expr.callee.object);
            return this.callMember(holder, expr.callee.name, expr.args, expr.line);
        }
        this.fail(expr.line, `还不支持调用 ${name || "这个函数"}。可以用 swap、visit，以及队列的 push / front / pop / empty`);
        return 0;
    }

    callName(callee) {
        if (callee.kind === "name") return callee.name;
        if (typeof callee === "string") return callee;
        if (callee.kind === "qual") {
            const object = callee.object.kind === "name" ? callee.object.name : "";
            return `${object}::${callee.name}`;
        }
        return "";
    }

    callMember(holder, name, args, line) {
        if (!holder || (holder.type !== "queue" && holder.type !== "stack")) {
            this.fail(line, "只有 queue 和 stack 可以调用 push、front、pop、empty");
        }
        if (name === "empty") return holder.items.length === 0;
        if (name === "push") {
            if (args.length !== 1) this.fail(line, "push 需要一个整数");
            const value = this.asNumber(this.eval(args[0]), line);
            if (holder.type === "queue") holder.items.push(value);
            else holder.items.push(value);
            return 0;
        }
        if (name === "pop") {
            if (holder.items.length === 0) this.fail(line, holder.type === "queue" ? "队列已经空了" : "栈已经空了");
            if (holder.type === "queue") holder.items.shift();
            else holder.items.pop();
            return 0;
        }
        if (name === "front" || name === "top") {
            if (holder.items.length === 0) this.fail(line, holder.type === "queue" ? "队列已经空了" : "栈已经空了");
            return holder.type === "queue" ? holder.items[0] : holder.items[holder.items.length - 1];
        }
        this.fail(line, `还不支持 .${name}()`);
        return 0;
    }

    requireArraySlot(expr) {
        if (expr.kind !== "index" || expr.object.kind !== "name" || expr.object.name !== "arr") {
            this.fail(expr.line, "swap 的参数要写成 arr[下标]");
        }
        const index = this.asNumber(this.eval(expr.index), expr.line);
        if (index < 0 || index >= this.values.length) this.fail(expr.line, `下标 ${index} 超出数组范围`);
        return index;
    }

    asNumber(value, line) {
        if (typeof value === "boolean") return value ? 1 : 0;
        if (typeof value === "number" && Number.isFinite(value)) return value;
        this.fail(line, "这里需要一个整数");
        return 0;
    }
}

function detectKind(source) {
    return /\bvisit\s*\(|\badj\s*\[/.test(source) ? "graph" : "array";
}

export function runLiveCode(source, options = {}) {
    const values = (options.values || [5, 1, 4, 2, 8]).map((value) => Number(value));
    if (values.some((value) => !Number.isFinite(value))) {
        throw new LiveCodeError("数组里要全是整数", 1);
    }
    const nodeIds = options.nodeIds || [];
    const adj = options.adj || new Map();
    const kind = detectKind(source);
    let statements;
    try {
        statements = new Parser(tokenize(source)).parseProgram();
    } catch (error) {
        if (error instanceof LiveCodeError) throw error;
        throw new LiveCodeError("这段代码没法读懂", 1);
    }
    const machine = new Machine(statements, {
        values,
        adj,
        nodeIds,
        startId: options.startId ?? (nodeIds.length ? Math.min(...nodeIds) : 0),
        kind,
    });
    machine.currentIndex = new Map();
    return machine.run();
}
