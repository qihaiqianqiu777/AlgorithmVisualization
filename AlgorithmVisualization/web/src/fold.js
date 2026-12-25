/**
 * 代码折叠范围。只读代码列表和 Monaco 共用同一套：花括号成对的一段，再加上同缩进的一段。
 * 同一行两边都有范围时，留更长的那段。
 */

function indentWidth(line) {
    let indent = 0;
    for (let index = 0; index < line.length; index += 1) {
        const code = line.charCodeAt(index);
        if (code === 32) indent += 1;
        else if (code === 9) indent = indent - (indent % 4) + 4;
        else return indent;
    }
    return -1;
}

function braceRanges(source) {
    const lines = source.split("\n");
    const ranges = [];
    const stack = [];
    let line = 1;
    let mode = "code";
    for (let index = 0; index < source.length; index += 1) {
        const char = source[index];
        const next = source[index + 1];
        if (char === "\n") {
            line += 1;
            if (mode === "line") mode = "code";
            continue;
        }
        if (mode === "line") continue;
        if (mode === "block") {
            if (char === "*" && next === "/") {
                mode = "code";
                index += 1;
            }
            continue;
        }
        if (mode === "string" || mode === "char") {
            if (char === "\\") {
                index += 1;
                continue;
            }
            if ((mode === "string" && char === "\"") || (mode === "char" && char === "'")) mode = "code";
            continue;
        }
        if (char === "/" && next === "/") {
            mode = "line";
            index += 1;
            continue;
        }
        if (char === "/" && next === "*") {
            mode = "block";
            index += 1;
            continue;
        }
        if (char === "\"") {
            mode = "string";
            continue;
        }
        if (char === "'") {
            mode = "char";
            continue;
        }
        if (char === "{") stack.push(line);
        else if (char === "}" && stack.length) {
            const open = stack.pop();
            let start = open;
            if ((lines[open - 1] || "").trim() === "{") {
                let previous = open - 1;
                while (previous > 0 && !(lines[previous - 1] || "").trim()) previous -= 1;
                if (previous > 0) start = previous;
            }
            if (line > start) ranges.push({ start, end: line });
        }
    }
    return ranges;
}

function indentRanges(source) {
    const lines = source.split("\n");
    const ranges = [];
    const previousRegions = [{ indent: -1, endAbove: lines.length + 1, line: lines.length + 1 }];
    for (let line = lines.length; line > 0; line -= 1) {
        const indent = indentWidth(lines[line - 1]);
        if (indent === -1) continue;
        let previous = previousRegions[previousRegions.length - 1];
        if (previous.indent > indent) {
            do {
                previousRegions.pop();
                previous = previousRegions[previousRegions.length - 1];
            } while (previous.indent > indent);
            const end = previous.endAbove - 1;
            if (end - line >= 1) ranges.push({ start: line, end });
        }
        if (previous.indent === indent) previous.endAbove = line;
        else previousRegions.push({ indent, endAbove: line, line });
    }
    return ranges;
}

export function foldRanges(source) {
    const text = String(source ?? "");
    const byStart = new Map();
    for (const range of [...braceRanges(text), ...indentRanges(text)]) {
        const existing = byStart.get(range.start);
        if (!existing || range.end > existing.end) byStart.set(range.start, range);
    }
    return [...byStart.values()].sort((left, right) => left.start - right.start || right.end - left.end);
}

export function hiddenLines(ranges, collapsedStarts) {
    const collapsed = collapsedStarts instanceof Set ? collapsedStarts : new Set(collapsedStarts);
    const hidden = new Set();
    for (const range of ranges) {
        if (!collapsed.has(range.start)) continue;
        for (let line = range.start + 1; line <= range.end; line += 1) hidden.add(line);
    }
    return hidden;
}

export function expandAround(ranges, collapsedStarts, line) {
    const collapsed = new Set(collapsedStarts);
    if (line < 1) return collapsed;
    for (const range of ranges) {
        if (collapsed.has(range.start) && line > range.start && line <= range.end) collapsed.delete(range.start);
    }
    return collapsed;
}
