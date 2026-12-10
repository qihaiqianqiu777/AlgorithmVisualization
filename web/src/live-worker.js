import { LiveCodeError, runLiveCode } from "./fluxa-runner.js";

self.onmessage = (event) => {
    const { id, source, generation } = event.data || {};
    try {
        const result = runLiveCode(source);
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
