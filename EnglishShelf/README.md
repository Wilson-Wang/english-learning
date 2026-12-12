# 英语书架

适用于 iPadOS 18 及以上的离线 PDF 和逐页音频阅读器。

## 构建和安装

1. 使用 Xcode 16 或更新版本打开 `EnglishShelf.xcodeproj`，等待 Swift Package Manager 获取 ZIPFoundation。
2. 在 Signing & Capabilities 中选择自己的开发团队，并在需要时更改 Bundle Identifier。
3. 选择 iPad 模拟器或连接的 iPad，运行 `EnglishShelf`。使用个人免费开发团队时需遵守 Apple 的安装期限。
4. 在 iPad 的“文件”中保存教材 ZIP，打开 App 并点击“导入剧集”。教材复制到设备后可离线使用。

## 教材 ZIP 格式

ZIP 根目录必须有 UTF-8 编码的 `manifest.json`。PDF 页码从文件实际第一页开始计数，未列出的页没有音频。文件路径相对于 ZIP 根目录，使用 `/`，区分大小写。封面为可选 JPG 或 PNG。

```json
{
  "formatVersion": 1,
  "seriesId": "journey-to-the-west",
  "title": "Journey to the West",
  "cover": "cover.jpg",
  "episodes": [
    {
      "id": "001",
      "title": "The Monkey",
      "pdf": "episodes/001/book.pdf",
      "pageAudio": {
        "3": "episodes/001/audio/page-003.mp3"
      }
    }
  ]
}
```

`seriesId`、剧名和分集 ID、名称不能为空。`episodes` 不可为空，集 ID 在同一剧中不可重复。`pageAudio` 必填，允许为空对象。页码必须是有效 PDF 页码，音频必须是可播放的 MP3。更新整部剧时保持剧集及分集 ID，App 会保留对应阅读进度。ID 按 Unicode 标准等价形式识别，同一文字的不同编码表示视为同一个 ID。

`Journey-to-the-West-sample.zip` 使用现有 PDF 和自动切片构建，包含一集。现有音频经过语音识别文本比对，仍需逐页试听确认边界和完整性；自动识别覆盖率不等于逐字核实。包可以用于验证导入与播放流程。
