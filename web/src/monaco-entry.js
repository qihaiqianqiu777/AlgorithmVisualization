import * as monaco from "../node_modules/monaco-editor/esm/vs/editor/editor.api.js";
import "../node_modules/monaco-editor/esm/vs/editor/contrib/folding/browser/folding.js";
import "../node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css";
import { conf, language } from "../node_modules/monaco-editor/esm/vs/languages/definitions/cpp/cpp.js";
import { foldRanges } from "./fold.js";

globalThis.monaco = monaco;
monaco.languages.register({ id: "cpp", extensions: [".cpp", ".cc", ".h", ".hpp"], aliases: ["C++", "cpp"] });
monaco.languages.setLanguageConfiguration("cpp", conf);
monaco.languages.setMonarchTokensProvider("cpp", language);
monaco.languages.registerFoldingRangeProvider("cpp", {
    provideFoldingRanges(model) {
        return foldRanges(model.getValue());
    },
});

let workerReady = false;

function ensureWorker() {
    if (workerReady) return;
    workerReady = true;
    globalThis.MonacoEnvironment = {
        getWorker() {
            return new Worker(new URL("./editor.worker.js", import.meta.url), { type: "module" });
        },
    };
}

export function createCppEditor(element, value, onChange, onBreakpoints, options = {}) {
    ensureWorker();
    element.replaceChildren();
    const editor = monaco.editor.create(element, {
        value,
        language: "cpp",
        theme: "vs-dark",
        automaticLayout: true,
        fontSize: options.fontSize || 14,
        fontFamily: "Menlo, Consolas, 'Courier New', monospace",
        fontLigatures: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "off",
        wrappingIndent: "indent",
        bracketPairColorization: { enabled: true },
        autoClosingBrackets: "languageDefined",
        autoIndent: "full",
        renderLineHighlight: "none",
        padding: { top: 8, bottom: 8 },
        overviewRulerLanes: 0,
        glyphMargin: true,
        lineDecorationsWidth: 16,
        folding: true,
        foldingStrategy: "auto",
        showFoldingControls: "always",
        foldingHighlight: true,
        unfoldOnClickAfterEndOfLine: true,
        mouseWheelZoom: true,
        hideCursorInOverviewRuler: true,
        scrollbar: { vertical: "visible", horizontal: "visible", verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
    });
    let applying = false;
    let decorations = [];
    let breakpointLines = [];
    let breakpointDecorations = [];
    let hoverDecorations = [];
    const paintBreakpoints = () => {
        breakpointDecorations = editor.deltaDecorations(breakpointDecorations, breakpointLines.map((line) => ({
            range: new monaco.Range(line, 1, line, 1),
            options: {
                isWholeLine: false,
                glyphMarginClassName: "breakpoint-glyph",
            },
        })));
    };
    const notify = () => {
        if (applying) return;
        onChange(editor.getValue());
    };
    const acceptPaste = (text) => {
        const incoming = String(text || "");
        const before = editor.getValue();
        const landed = () => {
            const now = editor.getValue();
            if (incoming && now === before) editor.trigger("keyboard", "paste", { text: incoming });
            notify();
        };
        setTimeout(landed, 0);
        setTimeout(landed, 80);
    };
    editor.onDidChangeModelContent((event) => {
        if (applying) return;
        if (event.isFlush) {
            onChange(editor.getValue());
            return;
        }
        notify();
    });
    editor.onDidPaste((event) => acceptPaste(event.text));
    element.addEventListener("paste", (event) => {
        acceptPaste(event.clipboardData?.getData("text/plain") || "");
    }, true);
    editor.onMouseDown((event) => {
        const kind = event.target.type;
        const margin = monaco.editor.MouseTargetType;
        if (kind !== margin.GUTTER_GLYPH_MARGIN && kind !== margin.GUTTER_LINE_NUMBERS) return;
        const line = event.target.position?.lineNumber;
        if (!line) return;
        if (breakpointLines.includes(line)) breakpointLines = breakpointLines.filter((item) => item !== line);
        else breakpointLines = [...breakpointLines, line].sort((left, right) => left - right);
        paintBreakpoints();
        onBreakpoints?.(breakpointLines.slice());
    });
    editor.onMouseMove((event) => {
        const kind = event.target.type;
        const margin = monaco.editor.MouseTargetType;
        const line = event.target.position?.lineNumber;
        const onMargin = kind === margin.GUTTER_GLYPH_MARGIN || kind === margin.GUTTER_LINE_NUMBERS;
        if (!onMargin || !line || breakpointLines.includes(line)) {
            hoverDecorations = editor.deltaDecorations(hoverDecorations, []);
            return;
        }
        hoverDecorations = editor.deltaDecorations(hoverDecorations, [{
            range: new monaco.Range(line, 1, line, 1),
            options: { glyphMarginClassName: "breakpoint-hover" },
        }]);
    });
    editor.onMouseLeave(() => {
        hoverDecorations = editor.deltaDecorations(hoverDecorations, []);
    });
    editor.onDidChangeConfiguration((event) => {
        if (event.hasChanged(monaco.editor.EditorOption.fontSize)) {
            options.onFontSize?.(editor.getOption(monaco.editor.EditorOption.fontSize));
        }
    });
    return {
        getValue: () => editor.getValue(),
        layout: () => editor.layout(),
        setValue(text) {
            applying = true;
            editor.setValue(text);
            applying = false;
        },
        highlightLine(line) {
            if (!line || line < 1) {
                decorations = editor.deltaDecorations(decorations, []);
                return;
            }
            decorations = editor.deltaDecorations(decorations, [{
                range: new monaco.Range(line, 1, line, 1),
                options: {
                    isWholeLine: true,
                    className: "execution-line",
                },
            }]);
            editor.revealLine(line);
        },
        focus: () => editor.focus(),
        setFontSize(size) {
            const px = Number(size) || 14;
            const lineHeight = Math.round(px * 1.5);
            editor.updateOptions({ fontSize: px, lineHeight });
            const node = editor.getContainerDomNode?.();
            if (node) {
                node.style.fontSize = `${px}px`;
                node.style.setProperty("--code-font-size", `${px}px`);
            }
            monaco.editor.remeasureFonts?.();
            editor.layout();
            editor.render?.(true);
            requestAnimationFrame(() => editor.layout());
        },
        setCompact(compact) {
            editor.updateOptions({ wordWrap: compact ? "on" : "off" });
            editor.layout();
        },
        getBreakpoints: () => breakpointLines.slice(),
        setBreakpoints(lines) {
            breakpointLines = [...new Set(lines.filter((line) => line > 0))].sort((left, right) => left - right);
            paintBreakpoints();
        },
        setError(line, column, message) {
            const model = editor.getModel();
            if (!model || !line) {
                if (model) monaco.editor.setModelMarkers(model, "algviz", []);
                return;
            }
            const start = Math.max(1, column || 1);
            const end = Math.max(start + 1, model.getLineMaxColumn(line));
            monaco.editor.setModelMarkers(model, "algviz", [{
                severity: monaco.MarkerSeverity.Error,
                message: message || "这里有错误",
                startLineNumber: line,
                startColumn: start,
                endLineNumber: line,
                endColumn: end,
            }]);
        },
    };
}
