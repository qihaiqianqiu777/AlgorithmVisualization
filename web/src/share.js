/**
 * 地址栏。
 * 空哈希是首页，#/bubble 这类是预制算法，#/live 和 #/file/id 打开编辑器。
 * 分享链接把源码和断点放在查询参数里，不经过服务器。
 */

export function sourceStamp(source) {
    let hash = 0;
    const text = String(source || "");
    for (let index = 0; index < text.length; index += 1) {
        hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
    }
    return String(hash);
}

export function encodeSource(source) {
    const bytes = new TextEncoder().encode(String(source || ""));
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeSource(token) {
    const text = String(token || "").trim();
    if (!text) return "";
    const pad = (4 - (text.length % 4)) % 4;
    const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat(pad);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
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
