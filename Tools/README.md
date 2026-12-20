# 教材工具

从仓库根目录运行命令。各系列保留自己的校对数据与处理顺序，通用的语音窗口计算集中在 `audio/speech_windows.py`。

| 目录 | 用途与入口 |
| --- | --- |
| [audio](audio/README.md) | PDF 正文抽取、逐页音频切分与复核。新增集使用单集暂存流程 |
| journey | 西游记完整包构建与验证，见 `build.py` 和 `verify.py` |
| littlefox | LittleFox 页级处理、对白校对和句子边界调整 |
| oxford | 牛津树 OCR、音频对齐和分级打包 |
| [textbook](textbook/教材包规范.md) | 通用封面、PDF 方向、句词定位和 v3 完整包制作 |

## 查看命令参数

```sh
python3 -m Tools.littlefox.refine_sentences --help
python3 -m Tools.oxford.build_v2 --help
python3 -m Tools.oxford.finalize_v2 --help
python3 Tools/textbook/prepare_covers.py --help
python3 Tools/textbook/build_textbook.py --help
```

牛津树工具使用 NumPy、ONNX Runtime、Pillow 和 PyMuPDF。封面处理需要 PyMuPDF。v3 定位工具在 macOS 上调用 Swift 编译器。逐页音频依赖见 [requirements.txt](audio/requirements.txt)。

## Junior 和 LittleFox v3

`junior/`、`littlefox-v3/` 保留批次制作与复核脚本。Junior 的 Python 脚本在其目录执行，LittleFox v3 的脚本在仓库根目录以 `PYTHONPATH=. python3 Tools/littlefox-v3/脚本名.py` 执行。两组 check.sh 均从仓库根目录执行。

词典输入 dict.csv、派生词库 lex 和原始教材保存在本机。重新制包前需先生成页面提取、音频及时间轴等中间数据。

## 网页离线词性表

在仓库根目录执行 `python3 Tools/textbook/build_pos.py`，从本地 ECDICT 文件 `Tools/littlefox-v3/dict.csv` 生成带许可声明的 `EnglishShelfWeb/word-pos.js`。常规网页构建直接使用已生成的索引，无需原词典或修改教材。
