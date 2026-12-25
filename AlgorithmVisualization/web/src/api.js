/**
 * 模块之间的晚绑定接口契约（JSDoc 类型定义 + 导出对象）。
 * 每个功能模块加载时通过 Object.assign(api, { ... }) 注册实现，
 * 状态本身集中在 session.js。有了这里的 JSDoc 契约，配合 jsconfig.json
 * 编辑器可以直接做静态补全与未定义方法检查。
 *
 * @typedef {Object} AppApi
 * @property {() => boolean} showingGraph
 * @property {() => boolean} graphPage
 * @property {(fileId?: string | null) => string} sourceFor
 * @property {() => string} currentFileName
 * @property {() => void} persistEditor
 * @property {() => void} saveLivePositions
 * @property {(graph: any) => any} applyLivePositions
 * @property {(reason?: string) => void} commitLiveGraph
 * @property {() => void} changedGraph
 * @property {() => any} freshVisual
 * @property {() => boolean} editingLocked
 * @property {(text: string, action: () => void) => void} lockNotice
 * @property {() => void} syncConditionWas
 * @property {() => string} cursorFileId
 * @property {(source: string, cursor: number) => void} rememberCursor
 * @property {(source: string) => number} storedCursor
 * @property {() => string} loadCondition
 * @property {(value: string) => void} saveCondition
 * @property {() => void} invalidate
 * @property {() => any} metricsNow
 * @property {() => void} markDirty
 * @property {() => void} ensureFrame
 * @property {(ctx: CanvasRenderingContext2D, width: number, height: number, now: number) => void} paintBoard
 * @property {(now: number) => boolean} swapBusy
 * @property {(now: number) => void} frame
 * @property {(index: number) => void} seekTo
 * @property {(line: number, message: string) => void} stopAtBreakpoint
 * @property {() => void} paintWatch
 * @property {(value: any) => string} formatWatch
 * @property {(lines: number[]) => void} rememberBreakpoints
 * @property {() => void} restoreBreakpoints
 * @property {(error: any) => string} formatLiveError
 * @property {(algo: any, options?: any) => any} makeArray
 * @property {(algo: any) => void} openAlgo
 * @property {() => any[]} buildOps
 * @property {() => void} prepare
 * @property {(op: any, now?: number) => void} applyOne
 * @property {(target: number) => void} replayTo
 * @property {() => void} play
 * @property {() => void} pause
 * @property {() => void} step
 * @property {(mode: "over" | "out") => void} jumpBy
 * @property {() => void} back
 * @property {() => void} reset
 * @property {() => void} renderFileTree
 * @property {() => void} renderWelcome
 * @property {() => void} renderTabs
 * @property {(algoId: string, fileId?: string | null) => void} openFile
 * @property {() => void} renderStageChrome
 * @property {() => void} renderLegend
 * @property {() => void} renderTools
 * @property {() => void} reshuffle
 * @property {() => void} renderOptions
 * @property {() => void} applyCodeFolds
 * @property {() => void} buildCodeList
 * @property {(line: number) => void} renderCode
 * @property {() => void} renderStats
 * @property {() => void} renderTransport
 * @property {() => void} paintStatus
 * @property {(on: boolean) => void} setIntroMode
 * @property {() => void} stopIntroDemo
 * @property {() => void} startIntroDemo
 * @property {() => void} route
 * @property {(on: boolean) => void} setEditorMode
 * @property {() => boolean} isNarrow
 * @property {() => void} applySplit
 * @property {() => void} scheduleSplit
 * @property {() => any[]} currentStructures
 * @property {() => any} currentTable
 * @property {() => void} renderVars
 * @property {() => void} renderEditorChrome
 * @property {(line: number) => void} positionEditorHighlight
 * @property {(autoplay: boolean, options?: any) => void} compileLive
 * @property {(source: string) => void} loadLiveExample
 * @property {() => void} paintFontControls
 * @property {(size: number, fromEditor?: boolean) => void} applyFontSize
 * @property {() => void} preloadMonaco
 * @property {() => Promise<void>} openLive
 * @property {() => string} activeSource
 * @property {() => void} renderStepTable
 * @property {() => Promise<void>} exportAnimation
 */

/** @type {Partial<AppApi>} */
export const api = {};
