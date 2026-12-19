"""Build v2 Oxford Tree packages from the reviewed page cuts."""
import argparse
import json
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import onnxruntime as ort

from .reviewed_pages import PAGES


ROOT = Path.home() / "VSCodeProjects/牛津树"
PROCESSED = ROOT / "_processing/oxford_page_tools"

WORDS = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)?|[0-9]+")


def sentences(text):
    text = text.removeprefix("2. Read the story aloud. ")
    text = re.sub(r"［[^］]*］|\[[^\]]*[\u4e00-\u9fff][^\]]*\]", "", text)
    fixes = {"1nd": "and", "1re": "are", "1t": "at", "l1st": "last", "w1s": "was",
             "w1nt": "want", "s1id": "said", "t1ke": "take", "m1ic": "magic"}
    text = re.sub(r"\b[A-Za-z0-9]+\b", lambda m: fixes.get(m[0].lower(), m[0]), text)
    text = " ".join(text.split())
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+|(?<=[.!?][”"])\s+', text) if WORDS.search(s)]


def align(model, vocab, mp3, parts):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(mp3), "-ac", "1",
                                   "-ar", "16000", "-f", "f32le", "pipe:1"])
    audio = np.frombuffer(raw, dtype=np.float32)
    duration = len(audio) / 16000
    audio = (audio - audio.mean()) / np.sqrt(audio.var() + 1e-7)
    logits = model.run(None, {"input_values": audio[None]})[0][0]
    words = [w for s in parts for w in WORDS.findall(s.upper().replace("’", "'"))]
    # The CTC vocabulary has no digits. Preserve them in displayed text.
    chars, spans = [], []
    for sentence in parts:
        start = len(chars)
        for word in WORDS.findall(sentence.upper().replace("’", "'")):
            word = re.sub("[^A-Z']", "", word)
            if not word:
                continue
            if chars:
                chars.append(vocab["|"])
            chars.extend(vocab[c] for c in word)
        spans.append((start, len(chars)))
    if not chars or any(a == b for a, b in spans):
        raise ValueError(f"No alignable text: {mp3}")
    # Viterbi alignment of the reference characters against CTC emissions.
    states = np.zeros(len(chars)*2+1, dtype=np.int64)
    states[1::2] = chars
    skip = np.zeros(len(states), dtype=bool)
    skip[2:] = (states[2:] != 0) & (states[2:] != states[:-2])
    score = np.full(len(states), -np.inf, dtype=np.float32)
    score[0] = 0
    back = np.zeros((len(logits), len(states)), dtype=np.uint8)
    for t, frame in enumerate(logits):
        one = np.concatenate(([-np.inf], score[:-1]))
        two = np.concatenate(([-np.inf, -np.inf], score[:-2]))
        two[~skip] = -np.inf
        options = np.stack((score, one, two))
        choice = options.argmax(axis=0)
        back[t] = choice
        score = options[choice, np.arange(len(states))] + frame[states]
    state = len(states)-1 if score[-1] >= score[-2] else len(states)-2
    if not np.isfinite(score[state]):
        raise ValueError(f"Reference longer than audio: {mp3}")
    frames = np.full(len(chars), -1, dtype=int)
    ends = np.full(len(chars), -1, dtype=int)
    for t in range(len(logits)-1, -1, -1):
        if state % 2:
            c = state//2
            frames[c] = t
            ends[c] = max(ends[c], t)
        state -= int(back[t, state])
    if np.any(frames < 0):
        raise ValueError(f"Incomplete CTC path: {mp3}")
    rows, last = [], 0
    step = duration / len(logits)
    for sentence, (a, b) in zip(parts, spans):
        while a < b and chars[a] == vocab["|"]:
            a += 1
        start = max(last, 0, round(frames[a]*step - .04, 3))
        end = min(round(duration, 3), round((ends[b-1]+1)*step + .04, 3))
        if end <= start:
            raise ValueError(f"Invalid sentence timing: {mp3}: {sentence}")
        rows.append(dict(text=sentence, start=start, end=end))
        last = end
    inverse = {v: k for k, v in vocab.items()}
    greedy = []
    previous = 0
    for token in logits.argmax(axis=1):
        if token and token != previous:
            greedy.append(inverse.get(int(token), ""))
        previous = token
    heard = WORDS.findall("".join(greedy).replace("|", " "))
    reference = [w.upper().replace("’", "'") for w in words]
    coverage = SequenceMatcher(None, reference, heard, autojunk=False).ratio()
    return rows, round(coverage, 3)



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Align page audio before running finalize_v2")
    parser.add_argument("stages", type=int, nargs="+")
    parser.add_argument("--model", type=Path, required=True, help="wav2vec2 directory containing model.onnx and vocab")
    parser.add_argument("--work", type=Path, default=PROCESSED / "v2")
    args = parser.parse_args()
    config = ort.SessionOptions()
    config.intra_op_num_threads = 2
    config.inter_op_num_threads = 1
    model = ort.InferenceSession(str(args.model / "model.onnx"), sess_options=config, providers=["CPUExecutionProvider"])
    vocab = json.loads((args.model / "vocab").read_text())
    for stage in args.stages:
        work = args.work / f"stage-{stage}"
        work.mkdir(parents=True, exist_ok=True)
        for pdf in sorted((ROOT / f"Stage {stage}").glob("*.pdf")):
            target = work / (pdf.stem[2:4] + ".json")
            pages = json.loads(target.read_text()) if target.exists() else {}
            for mp3 in sorted((pdf.parent / "page_audio" / pdf.stem).glob("page-*.mp3")):
                page = str(int(mp3.stem[-3:]))
                if (pdf.stem[:4], page) in {("3-28", "7"), ("6-13", "3")}:
                    continue  # Reviewed full-recording cuts are applied in finalize_v2.
                key = pdf.stem[:4], page
                if key in PAGES:
                    start, stop, text = PAGES[key]
                    original = next(p for p in pdf.parent.glob(key[0]+"*") if p.suffix.lower()==".mp3")
                    mp3 = work / f"{key[0]}-{page}.mp3"
                    subprocess.run(["ffmpeg","-v","error","-y","-i",str(original),"-ss",str(start),
                                    "-t",str(stop-start),"-map","0:a:0","-af","asetnsamples=n=1152:p=1",
                                    "-q:a","2",str(mp3)],check=True)
                    parts = text.split("|")
                elif page in pages:
                    continue
                else:
                    parts = sentences(mp3.with_suffix(".txt").read_text(encoding="utf-8"))
                rows, coverage = align(model, vocab, mp3, parts)
                pages[page] = dict(rows=rows, coverage=coverage)
            target.write_text(json.dumps(pages, ensure_ascii=False))
