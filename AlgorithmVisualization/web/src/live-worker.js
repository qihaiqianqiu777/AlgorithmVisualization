/**
 * 在主线程外面跑实时编译。
 * 长轨迹不会卡住页面；解释失败时把行号传回去，由 editor.js 画波浪线。
 */

import { LiveCodeError, runLiveCode } from "./fluxa-runner.js";

self.onmessage = (event) => {
    const { id, source, stdin, generation } = event.data || {};
    try {
        const result = runLiveCode(source, stdin);
        self.postMessage({ id, generation, ok: true, result });
    } catch (error) {
        self.postMessage({
            id,
            generation,
            ok: false,
            message: error?.message || "这段代码没法运行",
            line: error instanceof LiveCodeError ? error.line : 1,
            column: error instanceof LiveCodeError ? error.column : 1,
        });
    }
};
