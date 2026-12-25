/**
 * 图模式下的指针操作：添加、连线、删除、移动、设起点。
 * 实时编辑里能写回代码的改动交给 commitLiveGraph；预制图直接重算步骤。
 */

import { api } from "./api.js";
import { dom, state } from "./session.js";
import { hitEdge, hitNode } from "./draw.js";
import { toNorm } from "./geometry.js";
import {
    addEdge,
    addNode,
    moveNode,
    removeEdge,
    removeNode,
} from "./model.js";

function boardPoint(event) {
    const rect = dom.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function currentHit(point) {
    const metrics = api.metricsNow();
    if (!api.graphPage()) return { node: null, edge: null, metrics };
    return {
        node: hitNode(state.graph.nodes, point.x, point.y, metrics),
        edge: hitEdge(state.graph.nodes, state.graph.edges, point.x, point.y, metrics),
        metrics,
    };
}

function guardEdit() {
    if (!api.editingLocked()) return true;
    api.lockNotice("重置后可以继续改图。", null);
    return false;
}

function connectFrom(id) {
    if (!guardEdit()) return;
    if (state.pendingId == null) {
        state.pendingId = id;
        state.message = `已选中节点 ${id}，再点另一个节点连线。`;
        api.markDirty();
        return;
    }
    if (state.pendingId === id) {
        state.pendingId = null;
        state.message = "已取消连线。";
        api.markDirty();
        return;
    }
    const result = addEdge(state.graph, state.pendingId, id, api.metricsNow());
    state.pendingId = null;
    state.message = result.ok ? "已连上一条边。" : result.reason;
    if (result.ok) api.changedGraph(state.message);
    else api.markDirty();
}

function onPointerDown(event) {
    if (!api.graphPage()) return;
    const point = boardPoint(event);
    state.pointerPos = point;
    if (event.button === 2 || event.ctrlKey) {
        event.preventDefault();
        const hit = currentHit(point);
        if (hit.node) connectFrom(hit.node.id);
        return;
    }
    if (event.button !== 0) return;
    const hit = currentHit(point);
    state.pointer = {
        id: event.pointerId,
        x: point.x,
        y: point.y,
        node: hit.node,
        edge: hit.node ? null : hit.edge,
        moved: false,
    };
    dom.canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
    if (dom.stage.hidden) return;
    const point = boardPoint(event);
    state.pointerPos = point;
    if (api.graphPage()) {
        const hit = currentHit(point);
        state.hoverId = hit.node?.id ?? null;
    }
    if (!state.pointer || event.pointerId !== state.pointer.id || event.buttons === 0) return;
    const distance = Math.hypot(point.x - state.pointer.x, point.y - state.pointer.y);
    if (distance > 6) state.pointer.moved = true;
    if (!state.pointer.node || !state.pointer.moved) return;
    if (state.tool !== "add" && state.tool !== "move") return;
    if (!guardEdit()) return;
    const metrics = api.metricsNow();
    const next = toNorm(point.x, point.y, metrics);
    if (!moveNode(state.graph, state.pointer.node.id, next.x, next.y, metrics)) return;
    if (state.algo.id === "live") {
        api.saveLivePositions();
        api.markDirty();
    } else api.invalidate();
}

function onPointerUp(event) {
    const drag = state.pointer;
    if (!drag || event.pointerId !== drag.id) return;
    state.pointer = null;
    if (drag.moved || !api.graphPage()) return;
    const point = boardPoint(event);
    if (state.tool === "delete") {
        if (!guardEdit()) return;
        if (drag.node) {
            removeNode(state.graph, drag.node.id);
            if (state.pendingId === drag.node.id) state.pendingId = null;
            api.changedGraph(`已删除节点 ${drag.node.id}。`);
        } else if (drag.edge) {
            removeEdge(state.graph, drag.edge.from, drag.edge.to);
            api.changedGraph("已删除这条边。");
        }
        return;
    }
    if (state.tool === "connect" && drag.node) {
        connectFrom(drag.node.id);
        return;
    }
    if (state.tool === "start" && drag.node) {
        if (!guardEdit()) return;
        state.graph.startId = drag.node.id;
        api.changedGraph(`起点改成节点 ${drag.node.id}。`);
        return;
    }
    if (state.tool !== "add" && state.tool !== "move") return;
    const now = performance.now();
    if (drag.node) {
        if (state.lastTap && state.lastTap.kind === "node" && state.lastTap.id === drag.node.id && now - state.lastTap.time < 320) {
            if (!guardEdit()) return;
            const result = removeNode(state.graph, drag.node.id, { isolatedOnly: true });
            if (result.ok) api.changedGraph(`已删除节点 ${drag.node.id}。`);
            else {
                state.message = result.reason;
                api.markDirty();
            }
            state.lastTap = null;
            return;
        }
        state.lastTap = { kind: "node", id: drag.node.id, time: now };
        return;
    }
    if (drag.edge) {
        const key = `${drag.edge.from}-${drag.edge.to}`;
        if (state.lastTap && state.lastTap.kind === "edge" && state.lastTap.id === key && now - state.lastTap.time < 320) {
            if (!guardEdit()) return;
            removeEdge(state.graph, drag.edge.from, drag.edge.to);
            api.changedGraph("已删除这条边。");
            state.lastTap = null;
            return;
        }
        state.lastTap = { kind: "edge", id: key, time: now, x: point.x, y: point.y };
        return;
    }
    if (!guardEdit()) return;
    const metrics = api.metricsNow();
    const spot = toNorm(point.x, point.y, metrics);
    const node = addNode(state.graph, spot.x, spot.y, metrics);
    if (node) api.changedGraph(`已添加节点 ${node.id}。`);
    else {
        state.message = "这里离别的节点太近了。";
        api.markDirty();
    }
}

Object.assign(api, {
    boardPoint,
    currentHit,
    guardEdit,
    connectFrom,
    onPointerDown,
    onPointerMove,
    onPointerUp,
});

// 事件在模块加载时绑上。main.js 要等这些监听就位后再启动页面。
dom.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
dom.canvas.addEventListener("pointerdown", onPointerDown);
dom.canvas.addEventListener("pointermove", onPointerMove);
dom.canvas.addEventListener("pointerup", onPointerUp);
dom.canvas.addEventListener("pointercancel", onPointerUp);
dom.canvas.addEventListener("click", () => {
    if (state.algo?.kind === "array" && state.algo.id !== "live") api.reshuffle();
});
