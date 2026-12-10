import assert from "node:assert/strict";
import test from "node:test";

import { clampShare, clampVars, loadSplit, saveSplit, shareFromPointer } from "../src/split.js";

function memory() {
    const data = new Map();
    return {
        getItem(key) { return data.has(key) ? data.get(key) : null; },
        setItem(key, value) { data.set(key, String(value)); },
    };
}

test("分隔比例会限制最小宽度，并在刷新后保持", () => {
    assert.equal(clampShare(0.01, 1000, 220), 0.22);
    assert.equal(clampShare(0.95, 1000, 220), 0.78);
    const storage = memory();
    saveSplit(storage, { desktop: 0.66, mobile: 0.3 });
    const loaded = loadSplit(storage);
    assert.equal(loaded.desktop, 0.66);
    assert.equal(loaded.mobile, 0.3);
    assert.equal(loaded.vars, 0.32);
    assert.equal(loadSplit(memory()).desktop, 0.4);
    const again = memory();
    saveSplit(again, { desktop: 0.5, mobile: 0.5, vars: 0.9 });
    assert.equal(loadSplit(again).vars, clampVars(0.9));
});

test("向右拖分隔条时，左边的代码区变宽", () => {
    const share = shareFromPointer({ start: 100, size: 1000, client: 700, codeFirst: true, min: 220 });
    assert.equal(share, 0.6);
    const fromRight = shareFromPointer({ start: 0, size: 1000, client: 300, codeFirst: false, min: 220 });
    assert.equal(fromRight, 0.7);
});
