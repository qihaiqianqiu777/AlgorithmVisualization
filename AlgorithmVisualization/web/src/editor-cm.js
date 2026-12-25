/**
 * CodeMirror 6 的打包入口，只注册 C++ 高亮、折叠、查找替换和断点槽。
 * 替代 5.4MB 的 Monaco，保持与 editor.js 完全一致的适配器接口。
 * 构建脚本是 web/build.mjs，页面运行时加载的是 vendor/editor.js。
 */

import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import {
    HighlightStyle,
    bracketMatching,
    foldGutter,
    foldKeymap,
    foldService,
    indentOnInput,
    indentUnit,
    syntaxHighlighting,
} from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, RangeSet, StateEffect, StateField } from "@codemirror/state";
import {
    Decoration,
    EditorView,
    GutterMarker,
    drawSelection,
    gutter,
    keymap,
    lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { foldRanges } from "./fold.js";

const setBreakpointsEffect = StateEffect.define();
const setExecLineEffect = StateEffect.define();
const setErrorEffect = StateEffect.define();

class BreakpointMarker extends GutterMarker {
    toDOM() {
        const dot = document.createElement("span");
        dot.className = "cm-bp-dot";
        dot.setAttribute("aria-label", "断点");
        return dot;
    }
}

const bpMarker = new BreakpointMarker();

const breakpointField = StateField.define({
    create() {
        return RangeSet.empty;
    },
    update(set, tr) {
        let next = set.map(tr.changes);
        for (const effect of tr.effects) {
            if (effect.is(setBreakpointsEffect)) {
                const markers = [];
                const total = tr.state.doc.lines;
                const lines = [...new Set(effect.value.filter((l) => l >= 1 && l <= total))].sort((a, b) => a - b);
                for (const lineNo of lines) {
                    markers.push(bpMarker.range(tr.state.doc.line(lineNo).from));
                }
                next = RangeSet.of(markers);
            }
        }
        return next;
    },
});

const execLineDecoration = Decoration.line({ class: "execution-line" });

const execLineField = StateField.define({
    create() {
        return Decoration.none;
    },
    update(deco, tr) {
        let next = deco.map(tr.changes);
        for (const effect of tr.effects) {
            if (effect.is(setExecLineEffect)) {
                const lineNo = effect.value;
                if (!lineNo || lineNo < 1 || lineNo > tr.state.doc.lines) {
                    next = Decoration.none;
                } else {
                    next = Decoration.set([execLineDecoration.range(tr.state.doc.line(lineNo).from)]);
                }
            }
        }
        return next;
    },
    provide: (field) => EditorView.decorations.from(field),
});

const errorField = StateField.define({
    create() {
        return { deco: Decoration.none, info: null };
    },
    update(state, tr) {
        let deco = state.deco.map(tr.changes);
        let info = state.info;
        for (const effect of tr.effects) {
            if (effect.is(setErrorEffect)) {
                const payload = effect.value;
                if (!payload || !payload.line || payload.line < 1 || payload.line > tr.state.doc.lines) {
                    deco = Decoration.none;
                    info = null;
                } else {
                    const lineObj = tr.state.doc.line(payload.line);
                    const startOffset = Math.min(Math.max(0, (payload.column || 1) - 1), lineObj.length);
                    const from = lineObj.from + startOffset;
                    const to = Math.max(from, lineObj.to);
                    if (to > from) {
                        deco = Decoration.set([
                            Decoration.mark({
                                class: "cm-algviz-error",
                                attributes: { title: payload.message || "这里有错误" },
                            }).range(from, to),
                        ]);
                    } else {
                        deco = Decoration.set([
                            Decoration.line({
                                class: "cm-algviz-error-line",
                                attributes: { title: payload.message || "这里有错误" },
                            }).range(lineObj.from),
                        ]);
                    }
                    info = payload;
                }
            }
        }
        return { deco, info };
    },
    provide: (field) => EditorView.decorations.from(field, (value) => value.deco),
});

const algovizHighlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword, tags.typeName], color: "#7AA2FF", fontWeight: "700" },
    { tag: [tags.string, tags.character, tags.special(tags.string)], color: "#FF7A18" },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#C4B15A" },
    { tag: [tags.number, tags.integer, tags.float, tags.bool], color: "#FFE14A" },
    { tag: [tags.function(tags.variableName), tags.macroName], color: "#9CD1FF" },
    { tag: [tags.operator, tags.punctuation, tags.bracket], color: "#E6E6E6" },
]);

const algovizTheme = EditorView.theme({
    "&": {
        height: "100%",
        backgroundColor: "#14120A",
        color: "#F4F4F4",
        fontFamily: "Menlo, Consolas, 'WenQuanYi Micro Hei Mono', ui-monospace, monospace",
    },
    ".cm-scroller": {
        overflow: "auto",
        fontFamily: "inherit",
        lineHeight: "1.5",
    },
    ".cm-content": {
        padding: "8px 0",
        caretColor: "#FFD400",
    },
    ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "#FFD400",
        borderLeftWidth: "2px",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
        backgroundColor: "rgba(47, 107, 255, 0.42)",
    },
    ".cm-gutters": {
        backgroundColor: "#FFD400",
        color: "#5C4E12",
        borderRight: "2px solid #111111",
        userSelect: "none",
    },
    ".cm-activeLineGutter": {
        backgroundColor: "#FFD400",
        color: "#111111",
        fontWeight: "800",
    },
    ".cm-lineNumbers .cm-gutterElement": {
        padding: "0 6px 0 4px",
        minWidth: "28px",
        cursor: "pointer",
    },
    ".cm-bp-gutter": {
        width: "16px",
        cursor: "pointer",
    },
    ".cm-bp-gutter .cm-gutterElement": {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "0",
    },
    ".cm-bp-gutter .cm-gutterElement:hover::after": {
        content: '""',
        width: "8px",
        height: "8px",
        borderRadius: "50%",
        backgroundColor: "rgba(217, 48, 37, 0.35)",
    },
    ".cm-bp-gutter .cm-gutterElement:has(.cm-bp-dot):hover::after": {
        display: "none",
    },
    ".cm-bp-dot": {
        display: "inline-block",
        width: "9px",
        height: "9px",
        borderRadius: "50%",
        backgroundColor: "#d93025",
        border: "1px solid #111111",
    },
    ".cm-foldGutter .cm-gutterElement": {
        color: "#111111",
        padding: "0 4px 0 2px",
        cursor: "pointer",
        fontWeight: "700",
    },
    ".cm-foldPlaceholder": {
        backgroundColor: "#2a2614",
        color: "#ffd400",
        border: "1px solid #ffd400",
        borderRadius: "0",
        padding: "0 4px",
    },
    ".cm-matchingBracket": {
        backgroundColor: "rgba(255, 225, 74, 0.22)",
        outline: "1px solid #ffe14a",
    },
    ".cm-algviz-error": {
        textDecoration: "underline wavy #ff4d4f",
        textUnderlineOffset: "3px",
        backgroundColor: "rgba(255, 77, 79, 0.14)",
    },
    ".cm-algviz-error-line": {
        backgroundColor: "rgba(255, 77, 79, 0.16)",
    },
    ".cm-panels": {
        backgroundColor: "#14120A",
        color: "#F4F4F4",
        borderTop: "2px solid #FFD400",
    },
    ".cm-panels input, .cm-panels button": {
        backgroundColor: "#111111",
        color: "#FFD400",
        border: "1px solid #FFD400",
        borderRadius: "0",
    },
    ".cm-panels button:hover": {
        backgroundColor: "#FFD400",
        color: "#111111",
    },
}, { dark: true });

const customFoldService = foldService.of((state, lineStart) => {
    const lineNo = state.doc.lineAt(lineStart).number;
    const ranges = foldRanges(state.doc.toString());
    const found = ranges.find((range) => range.start === lineNo && range.end > range.start);
    if (!found) return null;
    const from = state.doc.line(found.start).to;
    const to = state.doc.line(Math.min(found.end, state.doc.lines)).to;
    return to > from ? { from, to } : null;
});

export function createCppEditor(element, value, onChange, onBreakpoints, options = {}) {
    element.replaceChildren();
    const wrapCompartment = new Compartment();
    const fontCompartment = new Compartment();
    let applying = false;
    let breakpointLines = [];
    let currentFontSize = Number(options.fontSize) || 14;

    const fontTheme = (px) => EditorView.theme({
        "&": { fontSize: `${px}px` },
        ".cm-scroller": { lineHeight: `${Math.round(px * 1.5)}px` },
    });

    const toggleBreakpointAt = (view, lineNo) => {
        if (!lineNo || lineNo < 1 || lineNo > view.state.doc.lines) return;
        if (breakpointLines.includes(lineNo)) {
            breakpointLines = breakpointLines.filter((item) => item !== lineNo);
        } else {
            breakpointLines = [...breakpointLines, lineNo].sort((a, b) => a - b);
        }
        view.dispatch({ effects: setBreakpointsEffect.of(breakpointLines) });
        onBreakpoints?.(breakpointLines.slice());
    };

    const bpGutter = gutter({
        class: "cm-bp-gutter",
        markers: (view) => view.state.field(breakpointField),
        initialSpacer: () => bpMarker,
        domEventHandlers: {
            mousedown(view, line) {
                toggleBreakpointAt(view, view.state.doc.lineAt(line.from).number);
                return true;
            },
        },
    });

    const lineNumberGutter = lineNumbers({
        domEventHandlers: {
            mousedown(view, line) {
                toggleBreakpointAt(view, view.state.doc.lineAt(line.from).number);
                return true;
            },
        },
    });

    const view = new EditorView({
        parent: element,
        state: EditorState.create({
            doc: String(value ?? ""),
            extensions: [
                algovizTheme,
                syntaxHighlighting(algovizHighlight),
                cpp(),
                indentUnit.of("    "),
                EditorState.tabSize.of(4),
                history(),
                drawSelection(),
                indentOnInput(),
                bracketMatching(),
                closeBrackets(),
                highlightSelectionMatches(),
                search({ top: false }),
                customFoldService,
                breakpointField,
                execLineField,
                errorField,
                bpGutter,
                lineNumberGutter,
                foldGutter({
                    openText: "▾",
                    closedText: "▸",
                }),
                wrapCompartment.of([]),
                fontCompartment.of(fontTheme(currentFontSize)),
                keymap.of([
                    ...closeBracketsKeymap,
                    ...defaultKeymap,
                    ...searchKeymap,
                    ...historyKeymap,
                    ...foldKeymap,
                    indentWithTab,
                ]),
                EditorView.updateListener.of((update) => {
                    if (!update.docChanged || applying) return;
                    onChange(update.state.doc.toString());
                }),
            ],
        }),
    });

    // 支持 Ctrl + 滚轮缩放字号，保持与原版一致
    view.dom.addEventListener("wheel", (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        const delta = event.deltaY < 0 ? 1 : -1;
        options.onFontSize?.(currentFontSize + delta);
    }, { passive: false });

    return {
        getValue: () => view.state.doc.toString(),
        layout: () => view.requestMeasure(),
        setValue(text) {
            const next = String(text ?? "");
            if (next === view.state.doc.toString()) return;
            applying = true;
            view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: next },
            });
            applying = false;
        },
        highlightLine(line) {
            const total = view.state.doc.lines;
            const valid = line >= 1 && line <= total ? line : 0;
            const effects = [setExecLineEffect.of(valid)];
            if (valid) effects.push(EditorView.scrollIntoView(view.state.doc.line(valid).from, { y: "nearest" }));
            view.dispatch({ effects });
        },
        focus: () => view.focus(),
        setFontSize(size) {
            currentFontSize = Number(size) || 14;
            view.dispatch({ effects: fontCompartment.reconfigure(fontTheme(currentFontSize)) });
            view.dom.style.setProperty("--code-font-size", `${currentFontSize}px`);
            view.requestMeasure();
        },
        setCompact(compact) {
            view.dispatch({
                effects: wrapCompartment.reconfigure(compact ? EditorView.lineWrapping : []),
            });
            view.requestMeasure();
        },
        getBreakpoints: () => breakpointLines.slice(),
        setBreakpoints(lines) {
            breakpointLines = [...new Set((lines || []).filter((line) => line > 0))].sort((a, b) => a - b);
            view.dispatch({ effects: setBreakpointsEffect.of(breakpointLines) });
        },
        setError(line, column, message) {
            if (!line) {
                view.dispatch({ effects: setErrorEffect.of(null) });
                return;
            }
            view.dispatch({
                effects: setErrorEffect.of({ line, column: column || 1, message: message || "这里有错误" }),
            });
        },
    };
}
