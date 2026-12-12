# English Learning

面向 iPad 的英语教材阅读项目，包括离线网页、原生 iPad App 和逐页音频处理工具。

## 源码目录

| 目录 | 内容 |
| --- | --- |
| `EnglishShelfWeb/` | 纯静态离线 Web App、ZIP 导入和 IndexedDB 存储，以及自动化测试 |
| `EnglishShelf/` | SwiftUI、PDFKit 和本地音频播放实现，包含 Xcode 工程 |
| `page_audio_tools/` | PDF 文本抽取、音频对齐、逐页切割和复核工具 |

网页恢复为已验证的 v11 功能，包括书架、教材导入/更新/删除、逐页显示、左右滑动、横竖屏适配、手动播放和阅读进度保存。大型教材导入采用先显式读取 ZIP 条目字节、再按集合并成 Blob 一次写入的方案，排障过程及 iPad 实测记录见 [网页 README](EnglishShelfWeb/README.md)。

## 本地运行网页

```sh
cd EnglishShelfWeb
python3 -m http.server 8000
```

打开 [本地英语书架](http://localhost:8000/英语书架.html)。iPad 的首次离线安装需使用受信任的 HTTPS 地址，具体操作见 [网页使用说明](EnglishShelfWeb/使用说明.md)。

网页依赖已嵌入 `英语书架.html`，部署时同时提供 `sw.js`、`manifest.webmanifest` 和 PNG 图标。`app.js`、`core.js`、`storage.js` 是便于维护和测试的源码，修改时需同步到 HTML 的对应内嵌脚本。

## 测试

```sh
cd EnglishShelfWeb
npm install
npm test
```

小型合成 ZIP 测试资源随源码提供。使用真实教材的测试需本地准备 `EnglishShelf/Journey-to-the-West-sample.zip`，大型教材测试需 `JourneyToTheWest/Journey-to-the-West-108-Episodes.zip`，缺少这些教材时对应测试会明确标记跳过。

## 原生 App 与音频工具

使用 Xcode 打开 `EnglishShelf/EnglishShelf.xcodeproj`。原生 App 的教材包规范见 [原生项目说明](EnglishShelf/README.md)，音频处理与保护已验收成果的规则见 [音频工具说明](page_audio_tools/README.md)。

本仓库托管源码、文档、图标与小型合成测试资源。教材 PDF、MP3、教材 ZIP、模型缓存和 Xcode 用户状态由 `.gitignore` 排除，需要时在本地另行准备。
