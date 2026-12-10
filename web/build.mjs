import * as esbuild from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

await mkdir("vendor", { recursive: true });
await copyFile("node_modules/fluxa-webcp/dist/index.esm.js", "vendor/fluxa-webcp.js");
await writeFile("vendor/fluxa-webcp.js", patchFluxa(await readFile("vendor/fluxa-webcp.js", "utf8")));

function patchFluxa(source) {
    if (source.includes("traceStatements(")) return source;
    const replacements = [
        [
            `        const debugInfo = this.buildDebugInfo();
        const action = this.options.onStep?.({
            line: location.line,
            kind,
            executionRange: this.currentExecutionRange,
            stepCount: this.stepCount,
            callStack: this.frameStack.map((frame) => ({
                functionName: frame.functionName,
                line: frame.line,
            })),
            debugInfo,
        });
        if (action === "pause") {
            throw new PauseTrap(this.stepCount, "step", debugInfo);
        }`,
            `        const capture = this.options.statementDebug !== true || kind === "statement";
        const debugInfo = capture ? this.buildDebugInfo() : null;
        const action = this.options.onStep?.({
            line: location.line,
            kind,
            executionRange: this.currentExecutionRange,
            stepCount: this.stepCount,
            callStack: this.frameStack.map((frame) => ({
                functionName: frame.functionName,
                line: frame.line,
            })),
            debugInfo,
        });
        if (action === "pause") {
            throw new PauseTrap(this.stepCount, "step", debugInfo ?? this.buildDebugInfo());
        }`,
        ],
        [
            `    executeStatement(stmt) {
        this.step(stmt, "statement");
        switch (stmt.kind) {`,
            `    executeStatement(stmt) {
        this.step(stmt, "statement");
        try {
        switch (stmt.kind) {`,
        ],
        [
            `                for (const expr of stmt.trailingExprs) {
                    this.evaluateExpr(expr);
                }
                return;
        }
    }
    applyIomanipulator(expr, fmt) {`,
            `                for (const expr of stmt.trailingExprs) {
                    this.evaluateExpr(expr);
                }
                return;
        }
        }
        finally {
            this.step(stmt, "statement");
        }
    }
    applyIomanipulator(expr, fmt) {`,
        ],
        [
            `    run() {
        return this.resume({ kind: "run", breakpoints: new Set(this.breakpoints) });
    }`,
            `    run() {
        return this.resume({ kind: "run", breakpoints: new Set(this.breakpoints) });
    }
    traceStatements(onStatement, maxSteps = 80000) {
        const compiled = compile(this.source);
        if (!compiled.ok) {
            const state = {
                status: "error",
                currentLine: compiled.errors[0]?.line ?? 1,
                callStack: [],
                output: { stdout: "", stderr: "" },
                error: createCompileErrorInfo(compiled.errors, DEFAULT_SOURCE_FILENAME),
                localVars: [],
                globalVars: [],
                arrays: [],
                watchList: [],
                input: { tokens: [], nextIndex: 0 },
                executionRange: null,
                stepCount: 0,
                pauseReason: null,
            };
            this.state = state;
            return { state, limited: false };
        }
        let limited = false;
        const result = runProgram(compiled.program, this.input, {
            statementDebug: true,
            onStep: (step) => {
                if (step.stepCount > maxSteps) {
                    limited = true;
                    return "pause";
                }
                if (step.kind !== "statement" || !step.debugInfo) return;
                const action = onStatement({
                    status: "paused",
                    currentLine: step.debugInfo.currentLine,
                    callStack: step.debugInfo.callStack,
                    output: { stdout: "", stderr: "" },
                    error: null,
                    localVars: step.debugInfo.localVars,
                    globalVars: step.debugInfo.globalVars,
                    arrays: step.debugInfo.arrays,
                    watchList: [],
                    input: step.debugInfo.input,
                    executionRange: step.debugInfo.executionRange,
                    stepCount: step.stepCount,
                    pauseReason: "step",
                });
                if (action === "pause") return "pause";
            },
        });
        const state = buildDebugState(result, limited ? "limit" : result.status === "paused" ? "step" : null, result.stepCount);
        this.state = state;
        return { state, limited };
    }`,
        ],
    ];
    let next = source;
    for (const [from, to] of replacements) {
        if (!next.includes(from)) throw new Error("Fluxa 补丁对不上，单步执行还是会从头重跑");
        next = next.replace(from, to);
    }
    return next;
}

await esbuild.build({
    entryPoints: ["src/monaco-entry.js"],
    bundle: true,
    format: "esm",
    outfile: "vendor/monaco.js",
    loader: {
        ".ttf": "file",
        ".css": "css",
    },
    assetNames: "assets/[name]",
    logLevel: "info",
});

await esbuild.build({
    entryPoints: ["node_modules/monaco-editor/esm/vs/editor/editor.worker.js"],
    bundle: true,
    format: "esm",
    outfile: "vendor/editor.worker.js",
    logLevel: "info",
});
