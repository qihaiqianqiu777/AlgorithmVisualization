# 网页版算法可视化

用浏览器打开的算法演示，对应仓库根目录里的 C++ / SFML 桌面程序。原来的桌面工程还在，没有删掉。

页面本身是静态文件。Monaco 和 Fluxa 已经打进 `vendor/`，打开时不再访问外部 CDN。改完编辑器或升级依赖后，需要重新打包一次：

```bash
cd web
npm install
npm run build
```

## 本地运行

在 `web` 目录里起一个静态服务器，再用浏览器打开。不要直接双击 `index.html`，浏览器会拦住里面的模块脚本。

```bash
cd web
python3 -m http.server 8080
```

然后打开 <http://localhost:8080>。

## 部署

网站是静态文件，部署时把站点根目录指到 `web`，不要指到整个仓库，也不要上传 `node_modules`。

需要上传的是：

- `index.html`
- `styles.css`
- `favicon.svg`
- `src/` 整个目录
- `vendor/` 整个目录（里面已经有 Monaco 和 Fluxa）

不需要先执行 `npm run build`。只有改了 `src/monaco-entry.js`，或升级了 Monaco / Fluxa 依赖，才要在 `web` 里执行 `npm install` 和 `npm run build`，然后把新生成的 `vendor/monaco.js`、`vendor/monaco.css`、`vendor/editor.worker.js` 一并上传。

- **Vercel**：导入这个 Git 仓库，Root Directory 填 `web`，Framework Preset 选 Other，Build Command 留空，Output Directory 留空。
- **GitHub Pages** 或其他静态托管：发布上面列出的文件。

## 页面里有什么

首页按类别进入各个算法。

- 图：添加节点、连线、删除、移动、指定起点、示例图、清空。电脑上也可以右键依次点两个节点来连线，双击孤立节点或边来删除。
- 排序、二分查找、滑动窗口：随机生成数据。排序可以切换算法，二分查找可以改目标，滑动窗口可以改长度。
- 左侧文件树可以新建 `.cpp`。自己建的文件能改名、删除，并自动存在浏览器本地，刷新还在。`live.cpp` 和内置算法文件不能删。编辑器旁可以复制代码、下载 `.cpp`。
- `live.cpp` 和新建文件用 Monaco 编辑，由 Fluxa-WebCP 在浏览器里解释。停手后自动重跑。`queue<int>` 和 `stack<int>` 会在运行前补成 `vector` 实现，编辑器里的行号不变。画面上队列和栈是一排格子。不支持 `struct` / `class`。
- 实时编辑在图模式下可以加节点、连线、删除和改起点。能写回代码的写法是 `vector<vector<int>> adj(n)` 加上 `addEdge(adj, u, v)`。节点坐标只留在浏览器里，不写进源码。
- 播放、暂停、单步、后退、重置，以及速度滑块。
- 键盘：空格播放或暂停，左右方向键单步，`R` 重置。

手机上按钮会自动换行，画布跟着屏幕变窄。连线请用上方的「连线」按钮。

## 和桌面版的关系

桌面版菜单里能打开的是广度优先、深度优先、迪杰斯特拉、普里姆、克鲁斯卡尔和拓扑排序。其中后四种当时还不能播放。排序、二分查找和滑动窗口的代码已经写了，但没有接到菜单上，而且和现在的界面基类对不上，桌面工程本身编不过。

网页版把这些算法都接上了，可以实际播放。伪代码高亮也按真正执行的那一行来标。桌面版排序和二分查找有几处行号传错了位置。

## 检查算法是否正确

```bash
node --test tests/*.test.mjs
```
