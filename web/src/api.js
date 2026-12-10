/**
 * 模块之间的晚绑定。
 * 每个文件加载时把自己的函数挂到这里，别的文件用 api.foo() 调用。
 * 状态本身不在这里，在 session.js。
 */
export const api = {};
