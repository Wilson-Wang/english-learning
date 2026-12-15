# English Learning

面向 iPad 的英语教材阅读项目，包括离线网页、原生 iPad App 和逐页音频处理工具。

## 源码目录

| 目录 | 内容 |
| --- | --- |
| `EnglishShelfWeb/` | 纯静态离线 Web App、ZIP 导入和 IndexedDB 存储，以及自动化测试 |
| `EnglishShelf/` | SwiftUI、PDFKit 和本地音频播放实现，包含 Xcode 工程 |
| `page_audio_tools/` | 西游记 PDF 文本抽取、音频对齐、逐页切割和复核工具 |
| `journey-west-build/` | 西游记 v2 教材包生成与校验 |
| `littlefox_page_tools/` | LittleFox 教材逐页处理与打包 |
| `oxford_page_tools/` | 牛津树 OCR、对齐、复核与打包 |

网页 v13 支持五种学习模式、横竖混排 PDF 与按句跟读。[正式网页](https://wilson-wang.github.io/english-learning/) 使用 [v2 教材包](EnglishShelfWeb/教材包规范.md)。修改网页源码后在 EnglishShelfWeb 运行 `node build.cjs`。大型教材的导入设计和历史实测见 [网页 README](EnglishShelfWeb/README.md)。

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

小型合成 ZIP 测试资源随源码提供。大型教材测试读取 `LittleFox/import_packages/Journey-to-the-West-v2.zip`。小型真实样例测试可选用同目录的 `Journey-to-the-West-sample-v2.zip`。缺少时对应测试跳过。

## 原生 App 与音频工具

使用 Xcode 打开 `EnglishShelf/EnglishShelf.xcodeproj`。原生 App 的教材包规范见 [原生项目说明](EnglishShelf/README.md)，音频处理与保护已验收成果的规则见 [音频工具说明](page_audio_tools/README.md)。

本仓库托管源码、文档、图标与小型合成测试资源。教材 PDF、MP3、教材 ZIP、模型缓存和 Xcode 用户状态由 `.gitignore` 排除，需要时在本地另行准备。

## 教材数据与过程文件

源码仓库只维护代码、脚本、文档及应用和测试所需的小型资源。原始教材、切片、OCR 缓存和生成的 ZIP 留在本机原目录。

- LittleFox 原始与成品数据位于 `~/VSCodeProjects/LittleFox/`，过程文件位于其 `_processing/` 下。路径由 `littlefox_page_tools/fox_paths.py`、`page_audio_tools/journey_paths.py` 和 `journey-west-build/west_paths.py` 管理。
- 牛津树数据位于 `~/VSCodeProjects/牛津树/`，过程文件位于 `_processing/oxford_page_tools/`。路径由 `oxford_page_tools/oxford_paths.py` 管理。
- LittleFox 和牛津树的旧版打包脚本将 ZIP 写入各自原目录的 `zip_output/`。西游记 v2 包写入 `LittleFox/import_packages/`，已有文件需先移走以免覆盖。
- 牛津树 OCR 脚本使用 Swift 源码，首次运行时在过程目录编译 OCR 程序。删除缓存后需重新执行 OCR 和音频识别步骤。

## 发布网页

从仓库根目录运行 `bash EnglishShelfWeb/publish-pages.sh`，将静态站点生成到 `docs/`。提交并推送到 `main` 后，GitHub Pages 从 `main /docs` 发布。
