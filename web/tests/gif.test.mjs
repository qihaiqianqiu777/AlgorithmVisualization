import assert from "node:assert/strict";
import test from "node:test";

import { encodeGif } from "../src/gif.js";

function frame(width, height, fill) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
        data[i] = fill[0];
        data[i + 1] = fill[1];
        data[i + 2] = fill[2];
        data[i + 3] = 255;
    }
    return { width, height, data };
}

test("导出的 GIF 有多帧，并且会循环播放", () => {
    const gif = encodeGif([
        frame(4, 2, [47, 107, 255]),
        frame(4, 2, [255, 122, 24]),
        frame(4, 2, [255, 225, 74]),
    ], 10);
    const header = String.fromCharCode(...gif.slice(0, 6));
    assert.equal(header, "GIF89a");
    const text = String.fromCharCode(...gif);
    assert.ok(text.includes("NETSCAPE2.0"));
    const images = gif.filter((byte) => byte === 0x2c).length;
    assert.equal(images, 3);
    assert.equal(gif.at(-1), 0x3b);
});
