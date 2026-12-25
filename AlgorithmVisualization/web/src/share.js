/**
 * 地址栏与分享链接。
 * 空哈希是首页，#/bubble 这类是预制算法，#/live 和 #/file/id 打开编辑器。
 * 分享链接把源码和断点放在查询参数里，不经过服务器；
 * 优先使用浏览器原生 deflate 压缩（z: 前缀），同时向后兼容旧版未压缩 Base64URL。
 */

export function sourceStamp(source) {
    let hash = 0;
    const text = String(source || "");
    for (let index = 0; index < text.length; index += 1) {
        hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
    }
    return String(hash);
}

function bytesToBase64Url(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(token) {
    const pad = (4 - (token.length % 4)) % 4;
    const padded = token.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat(pad);
    const binary = atob(padded);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeSource(source) {
    const bytes = new TextEncoder().encode(String(source || ""));
    return bytesToBase64Url(bytes);
}

export function decodeSource(token) {
    const text = String(token || "").trim();
    if (!text) return "";
    if (text.startsWith("z:")) return "";
    return new TextDecoder().decode(base64UrlToBytes(text));
}

async function streamTransform(bytes, stream) {
    const writer = stream.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = stream.readable.getReader();
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

export async function encodeSourceCompact(source) {
    const raw = String(source || "");
    const plain = encodeSource(raw);
    if (typeof CompressionStream !== "function" || raw.length < 48) return plain;
    try {
        const bytes = new TextEncoder().encode(raw);
        const compressed = await streamTransform(bytes, new CompressionStream("deflate"));
        const token = `z:${bytesToBase64Url(compressed)}`;
        return token.length < plain.length ? token : plain;
    } catch {
        return plain;
    }
}

export async function decodeSourceCompact(token) {
    const text = String(token || "").trim();
    if (!text) return "";
    if (!text.startsWith("z:")) return decodeSource(text);
    if (typeof DecompressionStream !== "function") {
        throw new Error("当前浏览器不支持解压分享链接");
    }
    const compressed = base64UrlToBytes(text.slice(2));
    const bytes = await streamTransform(compressed, new DecompressionStream("deflate"));
    return new TextDecoder().decode(bytes);
}

export function parseBreakpointList(text) {
    const lines = String(text || "").split(/[,\s]+/).map((item) => Number(item));
    return [...new Set(lines.filter((line) => Number.isInteger(line) && line > 0))].sort((left, right) => left - right);
}

export function parseRoute(hash) {
    const raw = String(hash || "").replace(/^#\/?/, "");
    const [path, query = ""] = raw.split("?");
    const params = new URLSearchParams(query);
    return { path, code: params.get("c") || "", breakpoints: parseBreakpointList(params.get("b")) };
}

export function shareHash(source, breakpoints = []) {
    const params = new URLSearchParams();
    params.set("c", encodeSource(source));
    const lines = parseBreakpointList(breakpoints.join(","));
    if (lines.length) params.set("b", lines.join(","));
    return `#/live?${params.toString()}`;
}

export async function shareHashCompact(source, breakpoints = []) {
    const params = new URLSearchParams();
    params.set("c", await encodeSourceCompact(source));
    const lines = parseBreakpointList(breakpoints.join(","));
    if (lines.length) params.set("b", lines.join(","));
    return `#/live?${params.toString()}`;
}
