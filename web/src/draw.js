/**
 * 只负责把当前画面画到 canvas 上：图、柱子、二维表、队列和栈。
 * 不改算法状态。命中测试给画布编辑用，坐标换算在 geometry.js。
 */

import { edgeId } from "./algorithms.js";
import { metricsFor, toPx } from "./geometry.js";

function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    if (length <= 0.001) return Math.hypot(px - ax, py - ay);
    const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / length));
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function nodePoint(node, metrics) {
    return toPx(node, metrics);
}

// 按设备像素比放大画布，上限 2，避免高分屏上把主线程画满。
export function prepareCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const pixelWidth = Math.max(1, Math.floor(width * dpr));
    const pixelHeight = Math.max(1, Math.floor(height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height, metrics: metricsFor(width, height) };
}

export function hitNode(nodes, px, py, metrics) {
    let found = null;
    let best = Infinity;
    for (const node of nodes) {
        const point = nodePoint(node, metrics);
        const distance = Math.hypot(point.x - px, point.y - py);
        if (distance <= metrics.radius + 6 && distance < best) {
            found = node;
            best = distance;
        }
    }
    return found;
}

export function hitEdge(nodes, edges, px, py, metrics) {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    let found = null;
    let best = 12;
    for (const edge of edges) {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) continue;
        const a = nodePoint(from, metrics);
        const b = nodePoint(to, metrics);
        const distance = pointSegmentDistance(px, py, a.x, a.y, b.x, b.y);
        if (distance < best) {
            best = distance;
            found = edge;
        }
    }
    return found;
}

const INK = "#111111";
const BLUE = "#2f6bff";
const YELLOW = "#ffe14a";
const ORANGE = "#ff7a18";
const PAPER = "#f4f4f4";

function inkFor(color) {
    return color === YELLOW || color === PAPER ? INK : "#ffffff";
}

function motionReduced() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function visualsSettled(visual) {
    if (motionReduced()) return true;
    const values = visual?.display;
    const shown = visual?.shown;
    if (!values?.length || !shown || shown.length !== values.length) return true;
    return shown.every((value, index) => Math.abs(value - Number(values[index])) < 0.35);
}

function shownValues(visual, values) {
    const targets = values.map((value) => Number(value) || 0);
    if (motionReduced() || !visual.shown || visual.shown.length !== targets.length) {
        visual.shown = targets.slice();
        return visual.shown;
    }
    visual.shown = visual.shown.map((shown, index) => {
        const target = targets[index];
        const next = shown + (target - shown) * 0.38;
        return Math.abs(target - next) < 0.35 ? target : next;
    });
    return visual.shown;
}

function drawGrid(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = "#14120a";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255, 212, 0, 0.55)";
    const gap = 28;
    for (let x = gap; x < width; x += gap) {
        for (let y = gap; y < height; y += gap) ctx.fillRect(x, y, 3, 3);
    }
    ctx.restore();
}

function trimToCircle(from, to, radius) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    return {
        x: from.x + (dx / length) * radius,
        y: from.y + (dy / length) * radius,
    };
}

function drawArrow(ctx, from, to, color, width, dashed) {
    const start = trimToCircle(from, to, 0);
    const end = to;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    if (dashed) ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const size = 9;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - size * Math.cos(angle - 0.4), end.y - size * Math.sin(angle - 0.4));
    ctx.lineTo(end.x - size * Math.cos(angle + 0.4), end.y - size * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawLine(ctx, from, to, color, width, dashed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    if (dashed) ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
}

function drawCurvedArrow(ctx, from, to, offset, color, lineWidth, dashed) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = (from.x + to.x) / 2 + nx * offset;
    const cy = (from.y + to.y) / 2 + ny * offset;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(cx, cy, to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const angle = Math.atan2(to.y - cy, to.x - cx);
    const head = 11;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(to.x, to.y);
    ctx.lineTo(to.x - head * Math.cos(angle - Math.PI / 6), to.y - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(to.x - head * Math.cos(angle + Math.PI / 6), to.y - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return {
        x: 0.25 * from.x + 0.5 * cx + 0.25 * to.x,
        y: 0.25 * from.y + 0.5 * cy + 0.25 * to.y,
    };
}

export function drawGraph(ctx, width, height, scene, time) {
    const metrics = metricsFor(width, height);
    drawGrid(ctx, width, height);
    const { model, visual, pendingId, pointer, hoverId, directed, weighted, showDistance } = scene;
    const byId = new Map(model.nodes.map((node) => [node.id, node]));

    if (!model.nodes.length) {
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "16px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("在空白处点一下，添加第一个节点", width / 2, height / 2);
        return;
    }

    const accepted = visual?.accepted ?? new Set();
    const parent = visual?.parent ?? new Map();
    const focusEdge = visual?.focusEdge;
    const directedPairs = directed
        ? new Set(model.edges.map((e) => `${e.from}->${e.to}`))
        : null;

    for (const edge of model.edges) {
        const fromNode = byId.get(edge.from);
        const toNode = byId.get(edge.to);
        if (!fromNode || !toNode) continue;
        const from = nodePoint(fromNode, metrics);
        const to = nodePoint(toNode, metrics);
        const key = edgeId(edge.from, edge.to, directed);
        const reverse = edgeId(edge.to, edge.from, directed);
        const hasReverse = Boolean(directed && edge.from !== edge.to && directedPairs.has(`${edge.to}->${edge.from}`));
        const chosen = accepted.has(key) || (!directed && accepted.has(reverse));
        const focused = focusEdge && (
            (focusEdge[0] === edge.from && focusEdge[1] === edge.to) ||
            (!directed && focusEdge[0] === edge.to && focusEdge[1] === edge.from)
        );
        const start = trimToCircle(from, to, metrics.radius);
        const end = trimToCircle(to, from, metrics.radius + (directed ? 2 : 0));
        const color = focused ? ORANGE : chosen ? YELLOW : BLUE;
        const lineWidth = focused ? 5 : chosen ? 4 : 2;
        let labelMid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
        if (hasReverse) {
            labelMid = drawCurvedArrow(ctx, start, end, 26, color, lineWidth, Boolean(focused && !motionReduced()));
        } else if (focused && !motionReduced()) {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = lineWidth;
            ctx.setLineDash([8, 6]);
            ctx.lineDashOffset = -((time / 28) % 14);
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.lineTo(end.x, end.y);
            ctx.stroke();
            ctx.restore();
        } else if (directed) drawArrow(ctx, start, end, color, lineWidth, false);
        else drawLine(ctx, start, end, color, lineWidth, false);

        if (weighted) {
            const mid = labelMid;
            const label = String(edge.weight);
            ctx.font = "700 13px WenQuanYi Micro Hei, PingFang SC, sans-serif";
            const box = ctx.measureText(label).width + 12;
            ctx.fillStyle = "#252526";
            ctx.strokeStyle = "#3c3c3c";
            roundRect(ctx, mid.x - box / 2, mid.y - 11, box, 22, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#dddddd";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, mid.x, mid.y + 0.5);
        }
    }

    if (!directed) {
        for (const [child, parentId] of parent) {
            const key = edgeId(parentId, child, false);
            if (accepted.has(key)) continue;
            const fromNode = byId.get(parentId);
            const toNode = byId.get(child);
            if (!fromNode || !toNode) continue;
            const from = trimToCircle(nodePoint(fromNode, metrics), nodePoint(toNode, metrics), metrics.radius);
            const to = trimToCircle(nodePoint(toNode, metrics), nodePoint(fromNode, metrics), metrics.radius);
            drawLine(ctx, from, to, BLUE, 2.5, true);
        }
    } else if (showDistance) {
        for (const [child, parentId] of parent) {
            const key = edgeId(parentId, child, true);
            if (accepted.has(key)) continue;
            const fromNode = byId.get(parentId);
            const toNode = byId.get(child);
            if (!fromNode || !toNode) continue;
            const from = trimToCircle(nodePoint(fromNode, metrics), nodePoint(toNode, metrics), metrics.radius);
            const to = trimToCircle(nodePoint(toNode, metrics), nodePoint(fromNode, metrics), metrics.radius + 2);
            drawArrow(ctx, from, to, BLUE, 2.5, true);
        }
    }

    if (pendingId != null && pointer) {
        const fromNode = byId.get(pendingId);
        if (fromNode) {
            const from = nodePoint(fromNode, metrics);
            const start = trimToCircle(from, pointer, metrics.radius);
            drawLine(ctx, start, pointer, YELLOW, 3, true);
        }
    }

    for (const node of model.nodes) {
        const point = nodePoint(node, metrics);
        const stateName = visual?.nodeState.get(node.id) ?? "default";
        const focused = visual?.focusNode === node.id;
        const pulse = motionReduced() ? 1 : 1 + Math.sin(time / 180) * (stateName === "active" ? 0.12 : 0.03);
        const radius = metrics.radius * pulse;
        ctx.save();
        ctx.shadowColor = "rgba(28, 52, 84, 0.16)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        const nodeFill = stateName === "visited" ? ORANGE : stateName === "active" ? YELLOW : BLUE;
        ctx.fillStyle = nodeFill;
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.lineWidth = node.id === pendingId ? 4 : focused ? 3.5 : 2;
        ctx.strokeStyle = node.id === pendingId ? YELLOW : focused ? ORANGE : node.id === hoverId ? PAPER : INK;
        ctx.stroke();
        if (model.startId === node.id) {
            ctx.beginPath();
            ctx.arc(point.x, point.y, radius + 6, 0, Math.PI * 2);
            ctx.strokeStyle = YELLOW;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.fillStyle = inkFor(nodeFill);
        ctx.font = `700 ${Math.round(radius * 0.72)}px "WenQuanYi Micro Hei", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(node.id), point.x, point.y + 0.5);
        ctx.restore();
        if (stateName === "visited") drawBadge(ctx, point.x + radius * 0.72, point.y - radius * 0.72, "访", ORANGE);
        else if (stateName === "active") drawBadge(ctx, point.x + radius * 0.72, point.y - radius * 0.72, "今", YELLOW);

        const order = visual?.order.get(node.id);
        const distance = showDistance ? visual?.distance.get(node.id) : undefined;
        if (order != null) {
            drawBadge(ctx, point.x - radius * 0.72, point.y - radius * 0.72, String(order + 1), BLUE);
        }
        if (distance != null) {
            ctx.font = "700 12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
            ctx.fillStyle = "#dddddd";
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillText(distance >= Number.MAX_SAFE_INTEGER / 2 ? "∞" : String(distance), point.x, point.y + radius + 6);
        }
    }
}

function markBar(ctx, x, y, width, height, kind) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, y + 2, Math.max(0, width - 4), Math.max(0, height - 4));
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    if (kind === "sorted") {
        ctx.beginPath();
        ctx.moveTo(x + width * 0.28, y + height * 0.52);
        ctx.lineTo(x + width * 0.44, y + height * 0.7);
        ctx.lineTo(x + width * 0.74, y + height * 0.32);
        ctx.stroke();
    } else {
        ctx.beginPath();
        for (let offset = -height; offset < width; offset += 7) {
            ctx.moveTo(x + offset, y + height);
            ctx.lineTo(x + offset + height * 0.45, y);
        }
        ctx.stroke();
    }
    ctx.restore();
}

function drawBadge(ctx, x, y, text, color) {
    ctx.save();
    ctx.font = "700 11px WenQuanYi Micro Hei, PingFang SC, sans-serif";
    const width = ctx.measureText(text).width + 10;
    ctx.fillStyle = color;
    roundRect(ctx, x - width / 2, y - 8, width, 16, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
}

function barColor(index, visual) {
    if (visual.sorted.has(index) || visual.mode === "found" && visual.highlights.includes(index)) {
        return PAPER;
    }
    if (visual.mode === "search" && visual.range && (index < visual.range.left || index > visual.range.right)) {
        return "#3a3a3a";
    }
    if (!visual.highlights.includes(index)) {
        if (visual.mode === "search" && visual.range && index >= visual.range.left && index <= visual.range.right) {
            return "#7aa2ff";
        }
        return BLUE;
    }
    if (visual.mode === "swap") return ORANGE;
    if (visual.mode === "assign") return "#5b8cff";
    if (visual.mode === "window") return ORANGE;
    if (visual.mode === "search" || visual.mode === "compare") return YELLOW;
    if (visual.mode === "done" || visual.mode === "found") return PAPER;
    return BLUE;
}

const NON_POINTER_NAMES = new Set([
    "n", "m", "k", "sum", "ans", "best", "total", "target", "key", "val", "value",
    "temp", "tmp", "count", "cnt", "len", "size", "seen", "found", "res", "result", "diff",
]);

export function extractArrayPointers(vars, count) {
    const byIndex = new Map();
    if (!vars || !count) return byIndex;
    const locals = vars.locals || [];
    for (const item of locals) {
        const name = String(item?.name || "");
        if (!name || NON_POINTER_NAMES.has(name.toLowerCase())) continue;
        const text = String(item?.value ?? "").trim();
        if (!/^-?\d+$/.test(text)) continue;
        const idx = Number(text);
        if (idx < 0 || idx >= count) continue;
        if (!byIndex.has(idx)) byIndex.set(idx, []);
        const list = byIndex.get(idx);
        if (list.length < 3 && !list.includes(name)) list.push(name);
    }
    return byIndex;
}

export function barHeightForValue(value, minValue, maxValue, maxHeight) {
    if (minValue < 0) {
        const span = Math.max(1, maxValue - minValue);
        return 16 + ((value - minValue) / span) * Math.max(16, maxHeight - 16);
    }
    const ceiling = Math.max(maxValue, 1);
    return Math.max(12, (value / ceiling) * maxHeight);
}

export function arrayBarLayout(width, height, values, vars = null) {
    const count = values?.length || 0;
    if (!count) return null;
    const gap = count > 14 ? 6 : 12;
    const padX = 24;
    const pointers = extractArrayPointers(vars, count);
    const padBottom = pointers.size ? 56 : 42;
    const padTop = 36;
    const usable = width - padX * 2;
    const barWidth = Math.max(16, Math.min(64, (usable - gap * (count - 1)) / count));
    const total = barWidth * count + gap * (count - 1);
    const origin = (width - total) / 2;
    const baseline = height - padBottom;
    const maxHeight = Math.max(40, baseline - padTop);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const slot = barWidth + gap;
    return { count, gap, padX, pointers, padBottom, padTop, barWidth, origin, baseline, maxHeight, minValue, maxValue, slot };
}

export function hitBar(width, height, values, px, py, vars = null) {
    const layout = arrayBarLayout(width, height, values, vars);
    if (!layout) return null;
    for (let index = 0; index < layout.count; index += 1) {
        const x = layout.origin + index * layout.slot;
        if (px < x - 2 || px > x + layout.barWidth + 2) continue;
        const barHeight = barHeightForValue(values[index], layout.minValue, layout.maxValue, layout.maxHeight);
        const y = layout.baseline - barHeight;
        if (py >= Math.min(y - 14, layout.baseline - 24) && py <= layout.baseline + 22) {
            return {
                index,
                value: values[index],
                x,
                y,
                width: layout.barWidth,
                height: barHeight,
                baseline: layout.baseline,
                maxHeight: layout.maxHeight,
                minValue: layout.minValue,
                maxValue: layout.maxValue,
            };
        }
    }
    return null;
}

export function drawArray(ctx, width, height, visual, time, vars = null) {
    drawGrid(ctx, width, height);
    const values = visual?.display ?? [];
    if (!values.length) {
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "16px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(visual?.note || "先生成一组数据", width / 2, height / 2);
        return;
    }

    const count = values.length;
    const gap = count > 14 ? 6 : 12;
    const padX = 24;
    const pointers = extractArrayPointers(vars, count);
    const padBottom = pointers.size ? 56 : 42;
    const padTop = 36;
    const usable = width - padX * 2;
    const barWidth = Math.max(16, Math.min(64, (usable - gap * (count - 1)) / count));
    const total = barWidth * count + gap * (count - 1);
    const origin = (width - total) / 2;
    const baseline = height - padBottom;
    const maxHeight = Math.max(40, baseline - padTop);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const slot = barWidth + gap;
    const heights = shownValues(visual, values);
    const reduce = motionReduced();

    let shift = new Map();
    if (visual.swap?.startedAt) {
        const elapsed = performance.now() - visual.swap.startedAt;
        const t = Math.min(1, elapsed / Math.max(1, visual.swap.wall || 1));
        const eased = t * t * (3 - 2 * t);
        const distance = (visual.swap.j - visual.swap.i) * slot * eased;
        shift.set(visual.swap.i, distance);
        shift.set(visual.swap.j, -distance);
    }
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(padX, baseline + 1);
    ctx.lineTo(width - padX, baseline + 1);
    ctx.stroke();

    values.forEach((value, index) => {
        const hot = visual.highlights.includes(index);
        const bounce = hot && !reduce ? 1 + Math.sin(time / 120) * 0.045 : 1;
        const barHeight = barHeightForValue(heights[index], minValue, maxValue, maxHeight) * bounce;
        const x = origin + index * slot + (shift.get(index) ?? 0);
        const y = baseline - barHeight;
        const color = barColor(index, visual);
        ctx.save();
        ctx.fillStyle = hot ? ORANGE : YELLOW;
        ctx.fillRect(x + 6, y + 6, barWidth, barHeight);
        ctx.fillStyle = color;
        ctx.fillRect(x, y, barWidth, barHeight);
        if (hot) {
            ctx.strokeStyle = INK;
            ctx.lineWidth = 3;
            ctx.strokeRect(x + 1.5, y + 1.5, barWidth - 3, barHeight - 3);
        }
        ctx.restore();
        if (visual.sorted?.has(index)) markBar(ctx, x, y, barWidth, barHeight, "sorted");
        else if (visual.mode === "swap" && visual.highlights.includes(index)) markBar(ctx, x, y, barWidth, barHeight, "swap");
        else if ((visual.mode === "compare" || visual.mode === "search") && visual.highlights.includes(index)) {
            ctx.fillStyle = "#1c2834";
            ctx.font = "700 11px WenQuanYi Micro Hei, PingFang SC, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(visual.mode === "search" ? "查" : "比", x + barWidth / 2, y + 12);
        }

        ctx.fillStyle = inkFor(color);
        ctx.font = `700 ${Math.max(11, Math.min(16, barWidth * 0.42))}px "WenQuanYi Micro Hei", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (barHeight > 28) ctx.fillText(String(value), x + barWidth / 2, y + Math.min(barHeight / 2, 22));
        else {
            ctx.fillStyle = "#dddddd";
            ctx.fillText(String(value), x + barWidth / 2, y - 10);
        }

        ctx.fillStyle = "#bbbbbb";
        ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textBaseline = "top";
        ctx.fillText(String(index), x + barWidth / 2, baseline + 8);

        if (visual.range && visual.mode === "search") {
            const tags = [];
            if (index === visual.range.left) tags.push("L");
            if (index === visual.range.right) tags.push("R");
            if (index === visual.range.mid) tags.push("M");
            if (tags.length) {
                ctx.fillStyle = "#9cdcfe";
                ctx.font = "700 11px WenQuanYi Micro Hei, PingFang SC, sans-serif";
                ctx.fillText(tags.join(""), x + barWidth / 2, baseline + 24);
            }
        } else {
            const ptags = pointers.get(index);
            if (ptags?.length) {
                const label = ptags.join(",");
                ctx.save();
                ctx.font = "700 11px Menlo, Consolas, monospace";
                const pillW = Math.min(barWidth + 12, ctx.measureText(label).width + 10);
                const px = x + barWidth / 2;
                const py = baseline + 25;
                ctx.fillStyle = YELLOW;
                ctx.fillRect(px - pillW / 2, py, pillW, 18);
                ctx.strokeStyle = INK;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(px - pillW / 2, py, pillW, 18);
                ctx.fillStyle = INK;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(label, px, py + 9.5);
                ctx.restore();
            }
        }
    });
}

// 完全二叉树 / 堆视图：把一维数组按 0-indexed 堆结构画成树（parent=(i-1)/2）
export function drawHeapTree(ctx, width, height, visual, time = 0, vars = null) {
    drawGrid(ctx, width, height);
    const values = visual?.display ?? [];
    if (!values.length) {
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "16px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(visual?.note || "先生成一组数据", width / 2, height / 2);
        return;
    }
    const count = values.length;
    const levels = Math.floor(Math.log2(count)) + 1;
    const padX = 28;
    const padTop = 36;
    const padBottom = 42;
    const levelGap = levels > 1 ? Math.min(88, (height - padTop - padBottom) / (levels - 1)) : 0;
    const maxCols = 1 << (levels - 1);
    const radius = Math.max(14, Math.min(24, (width - padX * 2) / Math.max(maxCols * 2.6, 6)));
    const pointers = extractArrayPointers(vars, count);
    const reduce = motionReduced();
    const pos = [];

    for (let i = 0; i < count; i += 1) {
        const level = Math.floor(Math.log2(i + 1));
        const offset = i - ((1 << level) - 1);
        const slots = 1 << level;
        const x = padX + ((offset + 0.5) / slots) * (width - padX * 2);
        const y = padTop + level * levelGap;
        pos.push({ x, y });
    }

    // 先画父子连线
    for (let i = 1; i < count; i += 1) {
        const p = Math.floor((i - 1) / 2);
        const parentPt = pos[p];
        const childPt = pos[i];
        const hot = visual.highlights.includes(i) && visual.highlights.includes(p);
        ctx.save();
        ctx.strokeStyle = hot ? ORANGE : YELLOW;
        ctx.lineWidth = hot ? 3.5 : 2;
        ctx.beginPath();
        ctx.moveTo(parentPt.x, parentPt.y);
        ctx.lineTo(childPt.x, childPt.y);
        ctx.stroke();
        ctx.restore();
    }

    // 再画树节点
    for (let i = 0; i < count; i += 1) {
        const pt = pos[i];
        const hot = visual.highlights.includes(i);
        const pulse = hot && !reduce ? 1 + Math.sin(time / 120) * 0.08 : 1;
        const r = radius * pulse;
        const fill = barColor(i, visual);
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x + 3, pt.y + 3, r, 0, Math.PI * 2);
        ctx.fillStyle = hot ? ORANGE : YELLOW;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = hot ? 3 : 2;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = inkFor(fill);
        ctx.font = `700 ${Math.max(11, Math.round(r * 0.72))}px "WenQuanYi Micro Hei", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(values[i]), pt.x, pt.y + 0.5);
        ctx.restore();

        // 下标角标
        drawBadge(ctx, pt.x - r * 0.78, pt.y - r * 0.78, String(i), "#252526");
        const ptags = pointers.get(i);
        if (ptags?.length) {
            drawBadge(ctx, pt.x, pt.y + r + 11, ptags.join(","), ORANGE);
        }
    }
}

// 双算法并排对比模式：上下分屏同步绘制两个排序算法与实时记分牌
export function drawCompareArrays(ctx, width, height, compare, cursor, time = 0) {
    if (!compare) return;
    const half = Math.floor(height / 2);
    const headerH = 28;
    const panels = [
        { top: 0, h: half, side: compare.primary, tag: "A" },
        { top: half, h: height - half, side: compare.secondary, tag: "B" },
    ];
    for (const panel of panels) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, panel.top, width, panel.h);
        ctx.clip();
        ctx.translate(0, panel.top + headerH);
        drawArray(ctx, width, Math.max(40, panel.h - headerH), panel.side.visual, time, null);
        ctx.restore();

        // 顶栏记分牌
        ctx.save();
        ctx.fillStyle = "#1d1a0f";
        ctx.fillRect(0, panel.top, width, headerH);
        ctx.strokeStyle = YELLOW;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, panel.top + headerH);
        ctx.lineTo(width, panel.top + headerH);
        ctx.stroke();
        const total = panel.side.ops.length;
        const done = cursor >= total && total > 0;
        const stepNow = Math.min(cursor, total);
        const v = panel.side.visual;
        const badgeText = `${panel.tag} · ${panel.side.algo.name}`;
        ctx.fillStyle = YELLOW;
        ctx.font = "700 12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeText, 12, panel.top + headerH / 2);
        const statsText = `步 ${stepNow}/${total}   比较 ${v.compares ?? 0}   交换 ${v.swaps ?? 0}${v.assigns ? `   写入 ${v.assigns}` : ""}${done ? "   ✓ 已完成" : ""}`;
        ctx.fillStyle = done ? "#7ef29d" : PAPER;
        ctx.textAlign = "right";
        ctx.fillText(statsText, width - 12, panel.top + headerH / 2);
        ctx.restore();
    }
    // 中间粗分隔线
    ctx.save();
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, half);
    ctx.lineTo(width, half);
    ctx.stroke();
    ctx.restore();
}

export function drawTable(ctx, width, height, table, time = 0) {
    drawGrid(ctx, width, height);
    const rows = table?.rows || [];
    if (!rows.length) {
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "16px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(table?.name ? `${table.name} 还没有写入` : "还没有二维表", width / 2, height / 2);
        return;
    }
    const cols = Math.max(...rows.map((row) => row.length), 1);
    const label = 28;
    const gap = 4;
    const cellW = Math.max(22, Math.min(64, (width - label - 16 - gap * cols) / cols));
    const cellH = Math.max(22, Math.min(48, (height - label - 16 - gap * rows.length) / rows.length));
    const focus = new Set((table.focus || []).map(([row, column]) => `${row},${column}`));
    const rounded = rows.length * cols <= 80;
    ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = YELLOW;
    for (let column = 0; column < cols; column += 1) {
        ctx.fillText(String(column), label + column * (cellW + gap) + cellW / 2, 16);
    }
    rows.forEach((row, rowIndex) => {
        const y = label + rowIndex * (cellH + gap);
        ctx.fillStyle = YELLOW;
        ctx.fillText(String(rowIndex), 14, y + cellH / 2);
        for (let column = 0; column < cols; column += 1) {
            const x = label + column * (cellW + gap);
            const hot = focus.has(`${rowIndex},${column}`);
            const lift = hot && !motionReduced() ? Math.sin(time / 140) * 1.5 : 0;
            ctx.fillStyle = hot ? ORANGE : YELLOW;
            ctx.fillRect(x + 4, y - lift + 4, cellW, cellH);
            ctx.fillStyle = hot ? YELLOW : BLUE;
            if (rounded) {
                roundRect(ctx, x, y - lift, cellW, cellH, 0);
                ctx.fill();
            } else ctx.fillRect(x, y - lift, cellW, cellH);
            if (hot) {
                ctx.strokeStyle = ORANGE;
                ctx.lineWidth = 3;
                ctx.strokeRect(x + 1.5, y - lift + 1.5, cellW - 3, cellH - 3);
            }
            const value = row[column];
            ctx.fillStyle = hot ? INK : "#ffffff";
            ctx.fillText(value == null || Number.isNaN(value) ? "" : String(value), x + cellW / 2, y - lift + cellH / 2);
        }
    });
}

export function drawStructures(ctx, width, height, structures, time = 0) {
    if (!structures?.length || height < 8) return;
    const rowHeight = height / structures.length;
    const reduce = motionReduced();
    structures.forEach((item, row) => {
        const top = row * rowHeight;
        const cells = item.values || [];
        ctx.fillStyle = "#14120a";
        ctx.fillRect(0, top, width, rowHeight);
        ctx.fillStyle = "rgba(255, 212, 0, 0.45)";
        for (let x = 28; x < width; x += 28) {
            for (let y = top + 14; y < top + rowHeight; y += 28) ctx.fillRect(x, y, 3, 3);
        }
        ctx.fillStyle = PAPER;
        ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const isPq = item.kind === "pq_max" || item.kind === "pq_min";
        const isMap = item.kind === "map";
        const head = item.kind === "queue"
            ? "队头"
            : item.kind === "stack"
                ? "栈底"
                : item.kind === "pq_max"
                    ? "大根堆顶"
                    : item.kind === "pq_min"
                        ? "小根堆顶"
                        : isMap
                            ? "映射"
                            : "数组";
        const tail = item.kind === "queue" ? "队尾" : item.kind === "stack" ? "栈顶" : "";
        ctx.fillText(`${item.name} ${head}`, 8, top + rowHeight / 2);
        const labelWidth = 36;
        const startX = isPq ? 104 : 86;
        const gap = 6;
        const available = Math.max(40, width - startX - labelWidth - 12);
        if (isMap) {
            const entries = item.entries || [];
            if (!entries.length) {
                ctx.fillStyle = YELLOW;
                ctx.fillText("空", startX, top + rowHeight / 2);
                return;
            }
            const cardH = Math.max(24, Math.min(34, rowHeight - 10));
            const cardW = Math.max(54, Math.min(96, (available - gap * Math.max(0, entries.length - 1)) / entries.length));
            const y = top + (rowHeight - cardH) / 2;
            entries.forEach((entry, index) => {
                const x = startX + index * (cardW + gap);
                if (x + cardW > width - 8) return;
                const hot = item.activeKey && String(entry.key) === String(item.activeKey);
                const keyW = Math.max(22, Math.floor(cardW * 0.44));
                const valW = cardW - keyW;
                ctx.fillStyle = hot ? ORANGE : YELLOW;
                ctx.fillRect(x + 3, y + 3, cardW, cardH);
                ctx.fillStyle = hot ? ORANGE : YELLOW;
                ctx.fillRect(x, y, keyW, cardH);
                ctx.fillStyle = hot ? "#2b250d" : BLUE;
                ctx.fillRect(x + keyW, y, valW, cardH);
                ctx.strokeStyle = INK;
                ctx.lineWidth = 2;
                ctx.strokeRect(x, y, cardW, cardH);
                ctx.beginPath();
                ctx.moveTo(x + keyW, y);
                ctx.lineTo(x + keyW, y + cardH);
                ctx.stroke();
                ctx.font = "700 11px Menlo, Consolas, monospace";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = INK;
                ctx.fillText(String(entry.key), x + keyW / 2, y + cardH / 2, keyW - 4);
                ctx.fillStyle = "#ffffff";
                ctx.fillText(String(entry.value), x + keyW + valW / 2, y + cardH / 2, valW - 4);
            });
            return;
        }
        const room = Math.max(36, Math.min(84, rowHeight * 0.62));
        const size = cells.length
            ? Math.max(28, Math.min(room, (available - gap * Math.max(0, cells.length - 1)) / cells.length))
            : room;
        if (!cells.length) {
            ctx.fillStyle = YELLOW;
            ctx.fillText("空", startX, top + rowHeight / 2);
            return;
        }
        cells.forEach((value, index) => {
            const x = startX + index * (size + gap);
            const y = top + Math.max(4, (rowHeight - size) / 2);
            const front = (item.kind === "queue" || isPq) && index === 0;
            const back = index === cells.length - 1;
            const hot = front || (item.kind === "stack" && back);
            const bounce = hot && !reduce ? 1 + Math.sin((time + index * 40) / 140) * 0.1 : 1;
            const cellSize = Math.min(size, rowHeight - 8) * bounce;
            const cell = isPq && index === 0 ? ORANGE : front ? YELLOW : back && !isPq ? ORANGE : BLUE;
            ctx.fillStyle = hot ? ORANGE : YELLOW;
            ctx.fillRect(x + 4, y + 4, cellSize, cellSize);
            ctx.fillStyle = cell;
            ctx.fillRect(x, y, cellSize, cellSize);
            ctx.fillStyle = inkFor(cell);
            ctx.font = `700 ${Math.max(10, Math.min(13, size * 0.42))}px WenQuanYi Micro Hei, PingFang SC, sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(String(value), x + cellSize / 2, y + cellSize / 2);
        });
        const endX = startX + cells.length * (size + gap) + 4;
        ctx.fillStyle = PAPER;
        ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "left";
        if (tail) ctx.fillText(tail, endX, top + rowHeight / 2);
    });
}

export function layoutCallTree(width, height, callTree, cursor) {
    const visible = (callTree || []).filter((node) => node.enteredAt <= Math.max(1, cursor));
    if (!visible.length) return { visible: [], pos: new Map(), boxes: [] };
    const byDepth = new Map();
    let maxDepth = 0;
    for (const node of visible) {
        if (!byDepth.has(node.depth)) byDepth.set(node.depth, []);
        byDepth.get(node.depth).push(node);
        if (node.depth > maxDepth) maxDepth = node.depth;
    }
    const padX = 28;
    const padY = 30;
    const rowGap = maxDepth > 0 ? Math.min(72, (height - padY * 2) / maxDepth) : 0;
    const pos = new Map();
    const boxes = [];
    for (const [depth, row] of byDepth) {
        const y = padY + depth * rowGap;
        const stepX = (width - padX * 2) / (row.length + 1);
        row.forEach((node, idx) => {
            const x = padX + stepX * (idx + 1);
            const label = node.args ? `${node.fn}(${node.args})` : `${node.fn}()`;
            const w = Math.min(160, Math.max(58, label.length * 7.6 + 18));
            const h = 26;
            pos.set(node.id, { x, y });
            boxes.push({ node, label, x, y, w, h });
        });
    }
    return { visible, pos, boxes };
}

export function hitCallTreeNode(width, height, callTree, cursor, px, py) {
    const { boxes } = layoutCallTree(width, height, callTree, cursor);
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
        const b = boxes[i];
        if (px >= b.x - b.w / 2 && px <= b.x + b.w / 2 && py >= b.y - b.h / 2 && py <= b.y + b.h / 2) {
            return b.node;
        }
    }
    return null;
}

// 绘制递归/函数调用树：按当前播放步数 cursor 动态展开已进入的调用节点（点击任意节点可跳转到该调用步）
export function drawCallTree(ctx, width, height, callTree, cursor, activeCallId = -1) {
    drawGrid(ctx, width, height);
    const { visible, pos, boxes } = layoutCallTree(width, height, callTree, cursor);
    if (!visible.length) {
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "15px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("当前代码没有可展示的函数调用树（写一个递归函数如 fib(n) 试试）", width / 2, height / 2);
        return;
    }

    // 先画父子连线
    for (const node of visible) {
        if (node.parentId < 0 || !pos.has(node.parentId)) continue;
        const p = pos.get(node.parentId);
        const c = pos.get(node.id);
        const active = node.id === activeCallId;
        ctx.save();
        ctx.strokeStyle = active ? YELLOW : BLUE;
        ctx.lineWidth = active ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 14);
        ctx.lineTo(c.x, c.y - 14);
        ctx.stroke();
        ctx.restore();
    }

    // 再画调用节点
    for (const box of boxes) {
        const { node, label, x, y, w, h } = box;
        const isActive = node.id === activeCallId;
        const isDone = node.exitedAt > 0 && cursor >= node.exitedAt && !isActive;
        ctx.save();
        ctx.font = "700 12px Menlo, Consolas, monospace";
        const boxW = Math.min(160, Math.max(w, ctx.measureText(label).width + 16));
        const fill = isActive ? YELLOW : isDone ? "#1f9d55" : BLUE;
        ctx.fillStyle = fill;
        ctx.fillRect(x - boxW / 2, y - h / 2, boxW, h);
        ctx.strokeStyle = isActive ? ORANGE : INK;
        ctx.lineWidth = isActive ? 3 : 2;
        ctx.strokeRect(x - boxW / 2, y - h / 2, boxW, h);
        ctx.fillStyle = inkFor(fill);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, y + 0.5, boxW - 8);
        ctx.restore();
    }
}
