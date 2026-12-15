# 西游记逐页音频

现有 `~/VSCodeProjects/LittleFox/JourneyToTheWest/page_audio/` 中第 001–108 集共 1,175 组 MP3/TXT，已通过页首尾验收，保留现有成品。处理新增音频时，明确指定新增的 PDF、原始 MP3 和独立的暂存目录，验收通过后再把新增集目录放入成品目录。本批验收清单位于 `~/VSCodeProjects/LittleFox/_processing/journey-page-tools/自动核对提示.txt`。

**现有批处理入口只适用于历史批次。** `batch_cut.py` 要求第 001–108 集的源文件全部存在，运行时会先删除目标集已有的逐页文件。`--start` 和 `--end` 也会覆盖所选集。新增音频按下面的单集流程处理。

## 切割规则

- 原始 PDF 与原始 MP3 按集配对，从原始 MP3 取样。以 PDF 的实际页码命名，例如 `page-003.mp3` 和 `page-003.txt`。同一集的所有文件直接放在集目录下。封面、版权页和无正文页跳过，页码保留。成品目录只放 MP3 和同名 TXT。
- 按 PDF 页内的正文顺序匹配录音。句子跨页时，分别保留前页和后页各自的文字及对应录音。相邻页共用一个切点，前页的结束时间等于后页的开始时间，不重复整句、不重叠、不漏有声内容。
- 用词级时间戳定位页界。有停顿时选在停顿内，连读时核对前页末词尾音和后页首词起音。拟声词可能以咳嗽、撞击等音效呈现，复核时检查对应声音是否完整保留。
- TXT 用 UTF-8。确认为原录音与 PDF 用词不同的地方，TXT 按录音写，并记下集数、页码、两种写法和复核依据，记录在 `~/VSCodeProjects/LittleFox/_processing/journey-page-tools/录音与PDF差异.txt`。先排除 PDF 抽取错误和识别器误读，尤其注意跨页排版或双页共享内容流造成的串页文字。

## 新增一集

1. **确认源文件。** 核对 PDF 页序、开头和结尾与整集录音相符。给新增集准备独立暂存目录，核对该集未出现在成品目录。
2. **生成初始切点。** 复用 `auto_cut.py` 的 `read_pages`、`transcribe`、`match_pages`，根据原录音词级时间戳对齐 PDF 页文本。以下命令只在终端打印候选时间点，替换示例中的源文件路径即可：

   ```bash
   PYTHONPATH=page_audio_tools python3 - "新增一集.pdf" "新增一集.mp3" <<'PY'
   import sys
   from pathlib import Path
   from faster_whisper import WhisperModel
   from auto_cut import match_pages, read_pages, transcribe

   pdf, source = map(Path, sys.argv[1:])
   model = WhisperModel(str(Path.home() / ".cache/whisper/faster-whisper-base"),
                        device="cpu", compute_type="int8")
   pages = read_pages(pdf)
   for item in match_pages(pages, transcribe(model, source), padding=0.2):
       print(f'page-{item["page"]:03}', item["status"],
             item.get("start"), item.get("end"),
             item.get("start_matched"), item.get("end_matched"))
   PY
   ```

   从项目根目录运行。本项目的 PDF 提取目前依赖 Codex 工作区 Python 中的 `pypdf`，切割依赖本机的 `ffmpeg` 和 `faster-whisper`。新增集用它自己的录音重新生成时间戳。`reviewed_boundaries.py` 记录的是指定录音已确认的修正，不能套用到其他录音。遇到封面规则不适用、重复页或正文没有找到匹配时，先核对 PDF 和录音再定切点。

3. **在暂存目录输出候选文件。** 按每页经核对的开始时间和时长从原录音截取 MP3，写入对应的同名 TXT。时长等于结束时间减去开始时间。下列命令以单页为例，`-n` 会保护已存在的文件。

   ```bash
   ffmpeg -n -v error -ss "$START" -i "$SOURCE_MP3" -t "$DURATION" \
     -map 0:a:0 -c:a libmp3lame -q:a 3 "$STAGING_DIR/page-003.mp3"
   ```

4. **完成页首尾复核后归档。** 通过下述检查后，把新增集的整个暂存目录归入 `LittleFox/JourneyToTheWest/page_audio/`，记录验收结果。所有集目录保持独立。

## 复核与定点修复

1. **核对文件。** 按 PDF 页码核对正文页应有的文件对。确认每页都有同名 UTF-8 TXT 和可读取、时长大于零的 MP3。可用 `ffprobe` 检查音频文件。
2. **核对原录音。** 将切片波形与原录音对照，确认实际起止位置，检查相邻两页的共用切点、页序和有声内容。波形能证明片段来源和时间范围，词语是否完整还要核对切点附近的声音。
3. **核对每页首尾。** 转写切片，和本页 TXT 的首尾词对照。若有漏词、异写或拟声词疑点，截取原录音切点前后的短窗口复听，必要时用另一识别器并看相邻两页。确认本页开头与结尾完整，相邻页的词归属正确。自动覆盖率和 `REVIEW` 标记用于筛查；**两端已确认时，仅有页中疑点的页面通过，不列入待确认清单。**
4. **只替换确认有问题的片段。** 先在暂存目录从原始 MP3 生成候选文件并复验。移动共用切点时，前页末尾和后页开头都受影响，按同一新时间从原录音重截两侧片段。其余页保留原文件。保留旧文件，候选通过文件、波形和页首尾检查后再替换，并记录集数、页码、原切点、新切点和复验结果。
5. **更新验收清单。** 以集为单位统计，任一正文页首尾未确认则该集待确认。记录通过集数、待确认集数、页码和具体疑点。已通过的 108 集不进入后续新增批次。

`verify_output.py` 和 `verify_waveform.py` 是现有 108 集的只读检查工具，依赖原批次的本地词级时间戳缓存。后续新增集按上述同一口径检查其文件和实际切点。

词级缓存、复核日志和临时音频写入 `LittleFox/_processing/journey-page-tools/`。批处理入口会覆盖所选集的逐页文件，运行前核对集数。
