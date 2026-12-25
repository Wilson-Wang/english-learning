# EnglishShelfWeb

**v0.7.0**　[打开正式站点](https://wilson-wang.github.io/english-learning/)。使用[新版 ZIP 规范](../Tools/textbook/教材包规范.md)。阅读页返回选集，选集页返回书架。上下栏常驻，PDF 自动适配屏幕，点 PDF 空白处从头听整页，单击句子只听该句，长按单词查词，左滑下一页、右滑上一页。跟读默认不再听一次，自动进入下一页，不连续播放下一集。联网打开后自动检查更新，手动更新入口在「设置 → 关于英语书架」。

离线英语教材阅读 Web App，面向 iPad Safari 和添加到主屏幕后的独立 Web App。教材包是 ZIP；教材目录、剧集 PDF、逐页 MP3 和阅读进度保存在 IndexedDB。

## 导入实现

当前有效方案经过 iPad Pro 2020 实机验证：约 1 GB、含 1283 个文件的教材 ZIP 在约 7 秒内导入，随后阅读和音频使用正常。此速度是用户在真机上的实测结果；不同 iPad、iPadOS 版本和可用空间可能不同。

导入按集处理：读取一集的 PDF 和 MP3，将每个 ZIP 条目显式物化为独立二进制数据，再合成这一集的 Blob；每集仅调用一次 `putAssets`，用一个 IndexedDB `put` 写入整集。书籍目录和各文件在 `episodeAssets` 中的 Blob 偏移索引在所有分集写入后提交。打开剧集时只从该集 Blob 中读取 PDF 或音频片段。

关键代码：

- `app.js` 的 `importBook`：逐集读取条目、统计读取和写入耗时，并调用 `putAssets`。
- `storage.js` 的 `putAssets`：生成文件偏移索引，并将一集的数据合成为一个 Blob、一次写入 `assets`。
- `library.js` 加载教材、渲染 PDF 并迁移收藏。
- `practice.js` 管理书架、复习队列、偏好设置和进度。
- `player.js` 处理阅读、复习、逐句播放、录音和回放。
- `sw.js`：离线缓存。构建时根据静态资源内容自动生成版本号，让已安装的 Web App 获取新版本。

### 为什么需要显式物化 ZIP 条目

ZIP 解压器提供的文件内容是源 ZIP Blob 的切片。最初直接把这些切片合并后写入 IndexedDB；在 iPad 模拟器的慢速测试中，处理到第 5 集时已用约 307 秒，其中显示数据库写入约 200 秒。另一次真机截图在 320.6 秒时仍显示清理临时文件。两次观测来自不同运行阶段，不能直接互相换算。

最终实现先对每个条目执行 `arrayBuffer()`，再用所得数据构造独立 Blob 后合并并写入。这样避免把引用源 ZIP 切片的复合 Blob 直接交给 WebKit 的 IndexedDB 持久化路径。显式复制导致“读取准备”阶段包含实际文件读取；因此界面中的数据库写入耗时仍可能包含浏览器内部持久化工作，两个计时是定位瓶颈的近似值。

“复合 Blob 引用源 ZIP 切片导致 WebKit 产生额外临时文件或复制”是根据慢速现象和这项改动提出的解释，尚未通过 iPadOS/WebKit 内部跟踪确认具体机制。可以确认的是，采用显式物化后，用户在 iPad Pro 2020 上实测导入耗时约 7 秒且教材可正常使用。

## 排障记录

1. **按文件写入过慢。** 1 GB ZIP 包含 1283 个文件；早期逐文件写 IndexedDB，iPad 上耗时很长。改为一集一个记录，减少数据库事务数。
2. **合并后仍然很慢。** 一集一个写入后，模拟器处理到第 5 集、总用时约 307 秒，数据库写入计时约 200 秒。问题不只是事务次数；导入记录显示文件读取准备耗时很少，瓶颈表现为写入阶段。
3. **清理进度遮住原始错误。** 导入失败后会等待删除本次 generation 的临时记录；长时间清理时，原错误容易被误认为清理本身就是最初故障。现在进入清理状态时会先显示导入错误名称和消息；若清理也失败，会同时报告两个错误。此前的截图只证明当时正在清理，不能据此断定清理的根因。
4. **物化条目再按集写入。** 每个 ZIP 条目先读取成独立字节，再将同一集的条目合成 Blob，每集一次 IndexedDB 写入。之后 iPad Pro 2020 实机约 7 秒导入完成，阅读及音频工作正常。这是当前应保留并使用的有效实现。

导入失败时应记录状态框里的错误类型、错误消息和阶段耗时；如果显示清理中，先读已显示的原始导入错误。不要仅凭“清理临时文件”进度推断故障来源。

## 验证记录

- 自动化：`NODE_PATH=/private/tmp/english-shelf-testing/node_modules npm --prefix EnglishShelfWeb test`，15 项通过；覆盖导入错误在清理等待期间仍可见，以及源 ZIP 切片在写入前会被物化。
- 静态检查：`node --check` 检查了 `app.js`、`storage.js`、`core.js` 和 `sw.js`，通过。
- Mac 浏览器：完整导入同一 1 GB / 1283 文件 ZIP，约 2.1 秒；打开第一集 PDF 并触发音频播放。此结果不代表 iPad 性能。
- iPad Pro 2020：用户报告约 7 秒完成导入，教材阅读和音频使用正常。
- 发布：有效实现对应 Service Worker 缓存版本 `english-shelf-app-v11`；部署提交 `b168763b4aa072019dc1d0060d077ff500ecba2a` 的 GitHub Pages Actions 检查成功。

## 开发

在本目录安装开发依赖并运行测试：

```sh
npm install
npm test
```

运行 `bash publish-pages.sh` 生成本地预览。推送网页改动到 `main` 后由 GitHub Actions 自动发布。iPad 联网启动后可检查更新。

更完整的安装、离线验证和数据保管说明见 [`使用说明.md`](使用说明.md)。

## 自动学习与离线验收

- discovery.js 根据查词、主动点读、手动重录和抽查等本地事件计算分数。challenges.js 提供语境填空、插图遮挡、设备端可选语音识别和复习间隔调整。analysis-export.js 导出不含录音的分析 ZIP。
- 教材制作时可将 AI 或人工校对的优质例句标成 `pageSentences[页码][句序].highlight = true`，短语继续使用 phrases。未标记的旧包按本地句型规则筛选，不请求在线模型。
- 在安装 Playwright 和 Chromium 的环境运行 `node tests/discovery.browser.cjs`。测试使用本机临时 HTTP 服务、模拟麦克风和合成教材，等待 Service Worker 接管后断网，再检查跨日重启、学习、录音、抽查、导出和恢复。
