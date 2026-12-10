/**
 * 图和数组的数据，不含播放。
 * 节点坐标是 0 到 1。加边、删点、压缩编号都在这里，画布上的手势只决定要不要调用。
 */

import { autoWeight } from "./geometry.js";

export function emptyGraph({ directed = false, weighted = false } = {}) {
    return {
        nodes: [],
        edges: [],
        directed,
        weighted,
        nextId: 0,
        startId: null,
    };
}

export function graphFromSample(sample, { directed = false, weighted = false } = {}) {
    const nodes = sample.nodes.map(([x, y], id) => ({ id, x, y }));
    const edges = sample.edges.map(([from, to, weight = 1]) => ({ from, to, weight }));
    return {
        nodes,
        edges,
        directed,
        weighted,
        nextId: nodes.length,
        startId: null,
    };
}

export function toAlgoGraph(model) {
    const adj = new Map();
    for (const node of model.nodes) adj.set(node.id, []);
    for (const edge of model.edges) {
        if (!adj.has(edge.from) || !adj.has(edge.to)) continue;
        adj.get(edge.from).push({ to: edge.to, weight: edge.weight });
        if (!model.directed) adj.get(edge.to).push({ to: edge.from, weight: edge.weight });
    }
    return {
        nodes: model.nodes.map((node) => ({ id: node.id })),
        adj,
        edges: model.edges.map((edge) => ({ ...edge })),
        directed: model.directed,
        startId: model.startId,
    };
}

export function nodeById(model, id) {
    return model.nodes.find((node) => node.id === id) ?? null;
}

export function edgeBetween(model, a, b) {
    return model.edges.find((edge) => {
        if (model.directed) return edge.from === a && edge.to === b;
        return (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a);
    }) ?? null;
}

export function canPlace(model, x, y, metrics, ignoreId = null) {
    const minDist = metrics.radius * 2.5;
    for (const node of model.nodes) {
        if (node.id === ignoreId) continue;
        const dx = (node.x - x) * (metrics.width - metrics.pad * 2);
        const dy = (node.y - y) * (metrics.height - metrics.pad * 2);
        if (dx * dx + dy * dy < minDist * minDist) return false;
    }
    return true;
}

export function addNode(model, x, y, metrics) {
    if (!canPlace(model, x, y, metrics)) return null;
    const node = { id: model.nextId, x, y };
    model.nextId += 1;
    model.nodes.push(node);
    return node;
}

export function addEdge(model, from, to, metrics) {
    if (from === to) return { ok: false, reason: "不能把节点连到自己。" };
    if (!nodeById(model, from) || !nodeById(model, to)) return { ok: false, reason: "节点不存在。" };
    if (edgeBetween(model, from, to)) return { ok: false, reason: "这条边已经有了。" };
    const fromNode = nodeById(model, from);
    const toNode = nodeById(model, to);
    const weight = model.weighted ? autoWeight(fromNode, toNode, metrics) : 1;
    model.edges.push({ from, to, weight });
    return { ok: true };
}

export function removeEdge(model, from, to) {
    const before = model.edges.length;
    model.edges = model.edges.filter((edge) => {
        if (model.directed) return !(edge.from === from && edge.to === to);
        return !((edge.from === from && edge.to === to) || (edge.from === to && edge.to === from));
    });
    return model.edges.length !== before;
}

export function removeNode(model, id, { isolatedOnly = false } = {}) {
    const connected = model.edges.some((edge) => edge.from === id || edge.to === id);
    if (isolatedOnly && connected) return { ok: false, reason: "这个节点还有边。双击只会删掉孤立节点，要用「删除」才能连边一起去掉。" };
    model.nodes = model.nodes.filter((node) => node.id !== id);
    model.edges = model.edges.filter((edge) => edge.from !== id && edge.to !== id);
    if (model.startId === id) model.startId = null;
    return { ok: true };
}

export function compactGraph(model) {
    const ordered = [...model.nodes].sort((left, right) => left.id - right.id);
    const map = new Map(ordered.map((node, index) => [node.id, index]));
    model.nodes = ordered.map((node, index) => ({ ...node, id: index }));
    model.edges = model.edges.map((edge) => ({
        ...edge,
        from: map.get(edge.from),
        to: map.get(edge.to),
    }));
    model.nextId = model.nodes.length;
    if (model.startId != null) model.startId = map.get(model.startId) ?? null;
    return model;
}

export function moveNode(model, id, x, y, metrics) {
    const node = nodeById(model, id);
    if (!node) return false;
    if (!canPlace(model, x, y, metrics, id)) return false;
    node.x = x;
    node.y = y;
    if (model.weighted) {
        for (const edge of model.edges) {
            if (edge.from !== id && edge.to !== id) continue;
            const other = nodeById(model, edge.from === id ? edge.to : edge.from);
            if (other) edge.weight = autoWeight(node, other, metrics);
        }
    }
    return true;
}

export function parseIntList(text) {
    const parts = String(text || "").split(/[\s,，]+/).filter(Boolean);
    if (!parts.length || parts.length > 24 || parts.some((part) => !/^-?\d+$/.test(part))) return null;
    return parts.map((part) => Number(part));
}

export function randomInts(count, random = Math.random) {
    const values = [];
    for (let index = 0; index < count; index += 1) {
        values.push(8 + Math.floor(random() * 88));
    }
    return values;
}

export function randomSortedUnique(count, random = Math.random) {
    const pool = new Set();
    while (pool.size < count) {
        pool.add(4 + Math.floor(random() * 92));
    }
    return [...pool].sort((a, b) => a - b);
}
