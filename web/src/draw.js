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

function drawGrid(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = "#1e1e1e";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    const gap = 28;
    for (let x = gap; x < width; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    for (let y = gap; y < height; y += gap) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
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

    for (const edge of model.edges) {
        const fromNode = byId.get(edge.from);
        const toNode = byId.get(edge.to);
        if (!fromNode || !toNode) continue;
        const from = nodePoint(fromNode, metrics);
        const to = nodePoint(toNode, metrics);
        const key = edgeId(edge.from, edge.to, directed);
        const reverse = edgeId(edge.to, edge.from, directed);
        const chosen = accepted.has(key) || (!directed && accepted.has(reverse));
        const focused = focusEdge && (
            (focusEdge[0] === edge.from && focusEdge[1] === edge.to) ||
            (!directed && focusEdge[0] === edge.to && focusEdge[1] === edge.from)
        );
        const start = trimToCircle(from, to, metrics.radius);
        const end = trimToCircle(to, from, metrics.radius + (directed ? 2 : 0));
        const color = focused ? "#e39b32" : chosen ? "#3dd68c" : "#c5c5c5";
        const lineWidth = focused ? 5 : chosen ? 4 : 2;
        if (directed) drawArrow(ctx, start, end, color, lineWidth, false);
        else drawLine(ctx, start, end, color, lineWidth, false);

        if (weighted) {
            const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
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
            drawLine(ctx, from, to, "#3d74d6", 2.5, true);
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
            drawArrow(ctx, from, to, "#3d74d6", 2.5, true);
        }
    }

    if (pendingId != null && pointer) {
        const fromNode = byId.get(pendingId);
        if (fromNode) {
            const from = nodePoint(fromNode, metrics);
            const start = trimToCircle(from, pointer, metrics.radius);
            drawLine(ctx, start, pointer, "rgba(242, 184, 32, 0.95)", 3, true);
        }
    }

    const pulse = 1 + Math.sin(time / 240) * 0.05;
    for (const node of model.nodes) {
        const point = nodePoint(node, metrics);
        const stateName = visual?.nodeState.get(node.id) ?? "default";
        const focused = visual?.focusNode === node.id;
        const radius = metrics.radius * (stateName === "active" ? pulse : 1);
        ctx.save();
        ctx.shadowColor = "rgba(28, 52, 84, 0.16)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = stateName === "visited" ? "#e53935" : stateName === "active" ? "#2ecc71" : "#ffffff";
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.lineWidth = node.id === pendingId ? 4 : focused ? 3.5 : 2;
        ctx.strokeStyle = node.id === pendingId ? "#f1c40f" : focused ? "#e39b32" : node.id === hoverId ? "#2f80ed" : "#202124";
        ctx.stroke();
        if (model.startId === node.id) {
            ctx.beginPath();
            ctx.arc(point.x, point.y, radius + 6, 0, Math.PI * 2);
            ctx.strokeStyle = "#2f80ed";
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.fillStyle = stateName === "default" ? "#1c2834" : "#ffffff";
        ctx.font = `700 ${Math.round(radius * 0.72)}px "WenQuanYi Micro Hei", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(node.id), point.x, point.y + 0.5);
        ctx.restore();
        if (stateName === "visited") drawBadge(ctx, point.x + radius * 0.72, point.y - radius * 0.72, "访", "#e53935");
        else if (stateName === "active") drawBadge(ctx, point.x + radius * 0.72, point.y - radius * 0.72, "今", "#1f9d55");

        const order = visual?.order.get(node.id);
        const distance = showDistance ? visual?.distance.get(node.id) : undefined;
        if (order != null) {
            drawBadge(ctx, point.x + radius * 0.7, point.y - radius * 0.75, String(order + 1), "#1f5fbf");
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
        return "#1f9d55";
    }
    if (visual.mode === "search" && visual.range && (index < visual.range.left || index > visual.range.right)) {
        return "#c5ced6";
    }
    if (!visual.highlights.includes(index)) {
        if (visual.mode === "search" && visual.range && index >= visual.range.left && index <= visual.range.right) {
            return "#7eb6f6";
        }
        return "#2f80ed";
    }
    if (visual.mode === "swap") return "#e53935";
    if (visual.mode === "assign") return "#3d74d6";
    if (visual.mode === "window") return "#e39b32";
    if (visual.mode === "search" || visual.mode === "compare") return "#f1c40f";
    if (visual.mode === "done" || visual.mode === "found") return "#1f9d55";
    return "#2f80ed";
}

export function drawArray(ctx, width, height, visual, time) {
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
    const padBottom = 42;
    const padTop = 36;
    const usable = width - padX * 2;
    const barWidth = Math.max(16, Math.min(64, (usable - gap * (count - 1)) / count));
    const total = barWidth * count + gap * (count - 1);
    const origin = (width - total) / 2;
    const baseline = height - padBottom;
    const maxHeight = Math.max(40, baseline - padTop);
    const maxValue = Math.max(...values, 1);
    const slot = barWidth + gap;

    let shift = new Map();
    if (visual.swap?.startedAt) {
        const elapsed = performance.now() - visual.swap.startedAt;
        const t = Math.min(1, elapsed / Math.max(1, visual.swap.wall || 1));
        const eased = t * t * (3 - 2 * t);
        const distance = (visual.swap.j - visual.swap.i) * slot * eased;
        shift.set(visual.swap.i, distance);
        shift.set(visual.swap.j, -distance);
    }
    void time;

    values.forEach((value, index) => {
        const barHeight = Math.max(12, (value / maxValue) * maxHeight);
        const x = origin + index * slot + (shift.get(index) ?? 0);
        const y = baseline - barHeight;
        const color = barColor(index, visual);
        ctx.save();
        ctx.shadowColor = "rgba(28, 52, 84, 0.12)";
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = color;
        roundRect(ctx, x, y, barWidth, barHeight, 8);
        ctx.fill();
        ctx.restore();
        if (visual.sorted?.has(index)) markBar(ctx, x, y, barWidth, barHeight, "sorted");
        else if (visual.mode === "swap" && visual.highlights.includes(index)) markBar(ctx, x, y, barWidth, barHeight, "swap");
        else if ((visual.mode === "compare" || visual.mode === "search") && visual.highlights.includes(index)) {
            ctx.fillStyle = "#1c2834";
            ctx.font = "700 11px WenQuanYi Micro Hei, PingFang SC, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(visual.mode === "search" ? "查" : "比", x + barWidth / 2, y + 12);
        }

        ctx.fillStyle = color === "#f1c40f" ? "#1c2834" : "#ffffff";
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
        }
    });
}

export function drawTable(ctx, width, height, table) {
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
    ctx.fillStyle = "#9cdcfe";
    for (let column = 0; column < cols; column += 1) {
        ctx.fillText(String(column), label + column * (cellW + gap) + cellW / 2, 16);
    }
    rows.forEach((row, rowIndex) => {
        const y = label + rowIndex * (cellH + gap);
        ctx.fillStyle = "#9cdcfe";
        ctx.fillText(String(rowIndex), 14, y + cellH / 2);
        for (let column = 0; column < cols; column += 1) {
            const x = label + column * (cellW + gap);
            const hot = focus.has(`${rowIndex},${column}`);
            ctx.fillStyle = hot ? "#f1c40f" : "#2f80ed";
            if (rounded) {
                roundRect(ctx, x, y, cellW, cellH, 4);
                ctx.fill();
            } else ctx.fillRect(x, y, cellW, cellH);
            const value = row[column];
            ctx.fillStyle = hot ? "#1c2834" : "#ffffff";
            ctx.fillText(value == null || Number.isNaN(value) ? "" : String(value), x + cellW / 2, y + cellH / 2);
        }
    });
}

export function drawStructures(ctx, width, height, structures) {
    if (!structures?.length || height < 8) return;
    const rowHeight = height / structures.length;
    structures.forEach((item, row) => {
        const top = row * rowHeight;
        const cells = item.values || [];
        ctx.fillStyle = "#252526";
        ctx.fillRect(0, top, width, rowHeight);
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const head = item.kind === "queue" ? "队头" : item.kind === "stack" ? "栈底" : "数组";
        const tail = item.kind === "queue" ? "队尾" : item.kind === "stack" ? "栈顶" : "";
        ctx.fillText(`${item.name} ${head}`, 8, top + rowHeight / 2);
        const labelWidth = 36;
        const startX = 86;
        const gap = 6;
        const available = Math.max(40, width - startX - labelWidth - 12);
        const size = cells.length
            ? Math.max(16, Math.min(34, (available - gap * Math.max(0, cells.length - 1)) / cells.length))
            : 28;
        if (!cells.length) {
            ctx.fillStyle = "#858585";
            ctx.fillText("空", startX, top + rowHeight / 2);
            return;
        }
        cells.forEach((value, index) => {
            const x = startX + index * (size + gap);
            const y = top + Math.max(4, (rowHeight - size) / 2);
            const front = item.kind === "queue" && index === 0;
            const back = index === cells.length - 1;
            ctx.fillStyle = front ? "#1f9d55" : back ? (item.kind === "stack" ? "#e39b32" : "#3d74d6") : "#2f80ed";
            roundRect(ctx, x, y, size, Math.min(size, rowHeight - 8), 4);
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.font = `700 ${Math.max(10, Math.min(13, size * 0.42))}px WenQuanYi Micro Hei, PingFang SC, sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(String(value), x + size / 2, y + Math.min(size, rowHeight - 8) / 2);
        });
        const endX = startX + cells.length * (size + gap) + 4;
        ctx.fillStyle = "#bbbbbb";
        ctx.font = "12px WenQuanYi Micro Hei, PingFang SC, sans-serif";
        ctx.textAlign = "left";
        if (tail) ctx.fillText(tail, endX, top + rowHeight / 2);
    });
}
