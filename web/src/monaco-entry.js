import * as monaco from "../node_modules/monaco-editor/esm/vs/editor/editor.api.js";
import { conf, language } from "../node_modules/monaco-editor/esm/vs/languages/definitions/cpp/cpp.js";

globalThis.monaco = monaco;
monaco.languages.register({ id: "cpp", extensions: [".cpp", ".cc", ".h", ".hpp"], aliases: ["C++", "cpp"] });
monaco.languages.setLanguageConfiguration("cpp", conf);
monaco.languages.setMonarchTokensProvider("cpp", language);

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

export function createCppEditor(element, value, onChange) {
    ensureWorker();
    const editor = monaco.editor.create(element, {
        value,
        language: "cpp",
        theme: "vs-dark",
        automaticLayout: true,
        fontSize: 14,
        fontFamily: "Menlo, Consolas, 'Courier New', monospace",
        fontLigatures: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        insertSpaces: true,
        wordWrap: "off",
        bracketPairColorization: { enabled: true },
        autoClosingBrackets: "languageDefined",
        autoIndent: "full",
        renderLineHighlight: "none",
        padding: { top: 8, bottom: 8 },
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        scrollbar: { vertical: "visible", horizontal: "visible", verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
    });
    let applying = false;
    let decorations = [];
    editor.onDidChangeModelContent(() => {
        if (!applying) onChange(editor.getValue());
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
        setCompact(compact) {
            editor.updateOptions({ fontSize: compact ? 12 : 14 });
            editor.layout();
        },
    };
}
