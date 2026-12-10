import assert from "node:assert/strict";
import test from "node:test";

import { clampFontSize, loadFontSize, saveFontSize, FONT_KEY } from "../src/editor-prefs.js";
import { expandAround, foldRanges, hiddenLines } from "../src/fold.js";

const bubble = `void bubble(vector<int>& arr, int n) {
    for (int i = 0; i + 1 < n; ++i) {
        if (arr[i] > arr[i + 1]) {
            swap(arr[i], arr[i + 1]);
        }
    }
}
`;

test("函数、循环和 if 都能折叠，单行初始值不能", () => {
    const ranges = foldRanges(bubble);
    assert.deepEqual(ranges.find((range) => range.start === 1), { start: 1, end: 7 });
    assert.deepEqual(ranges.find((range) => range.start === 2), { start: 2, end: 6 });
    assert.deepEqual(ranges.find((range) => range.start === 3), { start: 3, end: 5 });
    const initializer = foldRanges("int main() {\n    vector<int> arr = {5, 1, 4, 2, 8, 3};\n    return 0;\n}\n");
    assert.deepEqual(initializer, [{ start: 1, end: 4 }]);
});

test("没有大括号的外层循环按缩进折叠", () => {
    const source = `void sort(vector<int>& arr) {
    for (int d = n - 1; d > 0; --d)
        for (int i = 0; i < d; ++i) {
            swap(arr[i], arr[i + 1]);
        }
}
`;
    const ranges = foldRanges(source);
    assert.deepEqual(ranges.find((range) => range.start === 2), { start: 2, end: 5 });
    assert.ok(ranges.some((range) => range.start === 3));
});

test("左大括号单独占一行时，折叠从函数名那一行开始", () => {
    const source = "void visit(int node)\n{\n    (void)node;\n}\n";
    assert.deepEqual(foldRanges(source).find((range) => range.start === 1), { start: 1, end: 4 });
});

test("注释和字符串里的括号不产生折叠", () => {
    const source = "int main() {\n    // {\n    string s = \"{\";\n    return 0;\n}\n";
    assert.deepEqual(foldRanges(source), [{ start: 1, end: 5 }]);
});

test("折叠后只留下第一行，执行到里面会再展开", () => {
    const ranges = foldRanges(bubble);
    const hidden = hiddenLines(ranges, new Set([1]));
    assert.equal(hidden.has(1), false);
    assert.equal(hidden.has(2), true);
    assert.equal(hidden.has(7), true);
    const opened = expandAround(ranges, new Set([1, 2, 3]), 4);
    assert.equal(opened.size, 0);
});

test("字号会限制在范围内，并在刷新后保持", () => {
    assert.equal(clampFontSize(15), 16);
    assert.equal(clampFontSize(8), 12);
    assert.equal(clampFontSize(40), 28);
    const storage = new Map();
    const box = {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
    };
    assert.equal(loadFontSize(box), 14);
    saveFontSize(box, 18);
    assert.equal(box.getItem(FONT_KEY), "18");
    assert.equal(loadFontSize(box), 18);
});
