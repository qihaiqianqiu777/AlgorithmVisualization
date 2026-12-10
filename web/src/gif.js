/**
 * 把画布帧编成 GIF89a。不依赖额外库，调色板从这些帧里抽。
 * 导出按钮用它，播放本身不走这里。
 */

function bucketKey(r, g, b) {
    return ((r & 0xf8) << 16) | ((g & 0xf8) << 8) | (b & 0xf8);
}

function paletteFromFrames(frames) {
    const counts = new Map();
    for (const frame of frames) {
        const data = frame.data;
        for (let i = 0; i < data.length; i += 16) {
            const key = bucketKey(data[i], data[i + 1], data[i + 2]);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
    }
    const ranked = [...counts.entries()].sort((left, right) => right[1] - left[1]).slice(0, 256);
    const colors = ranked.map(([key]) => [(key >> 16) & 255, (key >> 8) & 255, key & 255]);
    if (!colors.length) colors.push([0, 0, 0]);
    while (colors.length < 256) colors.push(colors[colors.length - 1]);
    const indexByKey = new Map(ranked.map(([key], index) => [key, index]));
    return { colors, indexByKey };
}

function nearestIndex(colors, indexByKey, r, g, b) {
    const key = bucketKey(r, g, b);
    const known = indexByKey.get(key);
    if (known != null) return known;
    let best = 0;
    let bestScore = Infinity;
    const qr = r & 0xf8;
    const qg = g & 0xf8;
    const qb = b & 0xf8;
    for (let index = 0; index < colors.length; index += 1) {
        const [red, green, blue] = colors[index];
        const score = (red - qr) ** 2 + (green - qg) ** 2 + (blue - qb) ** 2;
        if (score < bestScore) {
            best = index;
            bestScore = score;
            if (score === 0) break;
        }
    }
    indexByKey.set(key, best);
    return best;
}

function lzw(minCodeSize, indices) {
    const clearCode = 1 << minCodeSize;
    const endCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = endCode + 1;
    let maxCode = (1 << codeSize) - 1;
    let cleared = false;
    let table = new Map();
    const bytes = [];
    let buffer = 0;
    let bits = 0;
    const write = (code) => {
        buffer += code * (2 ** bits);
        bits += codeSize;
        while (bits >= 8) {
            bytes.push(buffer & 255);
            buffer = Math.floor(buffer / 256);
            bits -= 8;
        }
        if (cleared) {
            codeSize = minCodeSize + 1;
            maxCode = (1 << codeSize) - 1;
            cleared = false;
        } else if (nextCode > maxCode && codeSize < 12) {
            codeSize += 1;
            maxCode = codeSize === 12 ? 1 << codeSize : (1 << codeSize) - 1;
        }
        if (code === endCode && bits) {
            bytes.push(buffer & 255);
            bits = 0;
        }
    };
    const reset = () => {
        table = new Map();
        nextCode = endCode + 1;
        cleared = true;
        write(clearCode);
    };
    write(clearCode);
    let prefix = indices[0] ?? 0;
    for (let i = 1; i < indices.length; i += 1) {
        const next = indices[i];
        const key = (prefix << 8) | next;
        const found = table.get(key);
        if (found != null) {
            prefix = found;
            continue;
        }
        write(prefix);
        if (nextCode < 4096) {
            table.set(key, nextCode);
            nextCode += 1;
        } else {
            reset();
        }
        prefix = next;
    }
    write(prefix);
    write(endCode);
    return bytes;
}

function subBlocks(bytes) {
    const parts = [];
    for (let offset = 0; offset < bytes.length; offset += 255) {
        const chunk = bytes.slice(offset, offset + 255);
        parts.push(chunk.length, ...chunk);
    }
    parts.push(0);
    return parts;
}

function word(value) {
    return [value & 255, (value >> 8) & 255];
}

export function encodeGif(frames, delay = 12) {
    if (!frames.length) throw new Error("没有画面可以导出");
    const width = frames[0].width;
    const height = frames[0].height;
    const { colors, indexByKey } = paletteFromFrames(frames);
    const bytes = [
        0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
        ...word(width), ...word(height),
        0xf7, 0x00, 0x00,
    ];
    for (const [red, green, blue] of colors) bytes.push(red, green, blue);
    bytes.push(
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00,
    );
    for (const frame of frames) {
        const indices = new Uint8Array(width * height);
        const data = frame.data;
        for (let pixel = 0, index = 0; pixel < data.length; pixel += 4, index += 1) {
            indices[index] = nearestIndex(colors, indexByKey, data[pixel], data[pixel + 1], data[pixel + 2]);
        }
        const packed = lzw(8, indices);
        bytes.push(
            0x21, 0xf9, 0x04, 0x04,
            delay & 255, (delay >> 8) & 255,
            0x00, 0x00,
            0x2c,
            ...word(0), ...word(0), ...word(width), ...word(height),
            0x00,
            8,
            ...subBlocks(packed),
        );
    }
    bytes.push(0x3b);
    return new Uint8Array(bytes);
}
