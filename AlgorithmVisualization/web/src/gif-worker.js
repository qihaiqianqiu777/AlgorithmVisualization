/**
 * 在主线程外面跑 GIF89a + LZW 编码，避免 90 帧导出时卡死页面。
 */

import { encodeGif } from "./gif.js";

self.onmessage = (event) => {
    const { id, frames, delayCs } = event.data || {};
    try {
        const bytes = encodeGif(frames, delayCs);
        self.postMessage({ id, ok: true, bytes }, [bytes.buffer]);
    } catch (error) {
        self.postMessage({
            id,
            ok: false,
            message: error?.message || "GIF 编码失败",
        });
    }
};
