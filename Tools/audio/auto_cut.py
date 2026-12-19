#!/usr/bin/env python3
"""Align a searchable English PDF with a narration MP3 and export page clips."""

import json
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path

from faster_whisper import WhisperModel


def words(text: str) -> list[str]:
    text = text.lower().replace("’", "'")
    for pattern, replacement in (
        (r"\b(?:ba[\s-]*(?:jay|jae|je|jie)|bajay|bajae|baje|bar[\s-]*jay|bajé)\b", "bajie"),
        (r"\b(?:wu|woo)[\s-]*(?:jing|ching|xing)\b", "wujing"),
        (r"\bwu[\s-]*kong\b", "wukong"),
        (r"\bguan[\s-]*yin\b", "guanyin"),
        (r"\b(?:lao[\s-]*zi|laoza|lausa)\b", "laozi"),
        (r"\byellow[\s-]*brows?\b", "yellowbrows"),
        (r"\b(?:good[\s-]*bye|goodbye)\b", "goodbye"),
        (r"\b(?:thunder[\s-]*clap|thunderclap)\b", "thunderclap"),
        (r"\b(?:daoist|taoist)s?\b", "daoist"),
        (r"\b(?:cymbals|symbols)\b", "cymbals"),
        (r"\b(?:kou|koo|coo|coup)\b", "kou"),
        (r"\b(?:subodhi|subodi|sabodi|saboni|sabote|suboti|subody)\b", "subodhi"),
        (r"\b(?:gibbon|gibben|given)\b", "gibbon"),
    ):
        text = re.sub(pattern, replacement, text)
    return re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)?", text)


def read_pages(pdf_path: Path) -> list[dict]:
    extractor = Path(__file__).with_name("extract_pdf.py")
    python = Path.home() / ".cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
    document = json.loads(subprocess.check_output([str(python), str(extractor), str(pdf_path)]))
    pages = []
    seen = {}
    for page_number, page in enumerate(document, start=1):
        text = page
        tokens = words(text)
        if not any(token.isalpha() for token in tokens):
            pages.append({"page": page_number, "tokens": [], "duplicate_of": None, "cover": False, "text": text})
            continue
        key = " ".join(tokens)
        duplicate_of = seen.get(key)
        if duplicate_of is None:
            seen[key] = page_number
        cover = page_number == 1 or "copyright" in tokens
        pages.append({"page": page_number, "tokens": tokens, "duplicate_of": duplicate_of, "cover": cover, "text": text})
    return pages


def transcribe(model: WhisperModel, audio_path: Path, word_timestamps: bool = True) -> list[dict]:
    segments, _ = model.transcribe(
        str(audio_path),
        language="en",
        word_timestamps=word_timestamps,
        vad_filter=False,
    )
    result = []
    for segment in segments:
        if word_timestamps:
            for item in segment.words or []:
                token = words(item.word)
                if token:
                    result.append({"text": token[0], "start": item.start, "end": item.end})
        else:
            result.extend({"text": token} for token in words(segment.text))
    return result


def align_transcript(transcript: list[dict]) -> list[dict]:
    aligned = []
    index = 0
    while index < len(transcript):
        for size in (3, 2):
            chunk = transcript[index:index + size]
            normalized = words(" ".join(item["text"] for item in chunk))
            if len(chunk) == size and len(normalized) == 1 and all(len(words(item["text"])) == 1 for item in chunk):
                aligned.append({"text": normalized[0], "start": chunk[0]["start"], "end": chunk[-1]["end"]})
                index += size
                break
        else:
            item = transcript[index]
            normalized = words(item["text"])
            if len(normalized) != 1:
                raise ValueError(f"timestamped word did not normalize to one token: {item['text']!r}")
            aligned.append({"text": normalized[0], "start": item["start"], "end": item["end"]})
            index += 1
    return aligned


def match_pages(pages: list[dict], transcript: list[dict], padding: float) -> list[dict]:
    reference = []
    page_spans = {}
    for page in pages:
        if page["duplicate_of"] is not None or not page["tokens"] or page["cover"]:
            continue
        start = len(reference)
        reference.extend(page["tokens"])
        page_spans[page["page"]] = (start, len(reference))

    transcript = align_transcript(transcript)
    heard = [item["text"] for item in transcript]
    matcher = SequenceMatcher(None, reference, heard, autojunk=False)
    ref_to_audio = {}
    for ref_start, audio_start, size in matcher.get_matching_blocks():
        for offset in range(size):
            ref_to_audio[ref_start + offset] = audio_start + offset
    audio_to_ref = {audio_index: ref_index for ref_index, audio_index in ref_to_audio.items()}

    matches = []
    for page in pages:
        if page["duplicate_of"] is not None:
            matches.append({"page": page["page"], "duplicate_of": page["duplicate_of"], "status": "duplicate"})
            continue
        if not page["tokens"]:
            matches.append({"page": page["page"], "status": "no_text"})
            continue
        if page["cover"]:
            matches.append({"page": page["page"], "status": "cover"})
            continue
        ref_start, ref_end = page_spans[page["page"]]
        indexes = [index for index in range(ref_start, ref_end) if index in ref_to_audio]
        coverage = len(indexes) / (ref_end - ref_start)
        if not indexes:
            matches.append({"page": page["page"], "status": "unmatched", "coverage": round(coverage, 3)})
            continue
        first_audio = transcript[ref_to_audio[indexes[0]]]
        last_audio = transcript[ref_to_audio[indexes[-1]]]
        matches.append({
            "page": page["page"],
            "start": max(0.0, first_audio["start"] - padding),
            "end": last_audio["end"] + padding,
            "coverage": round(coverage, 3),
            "first_match_index": indexes[0] - ref_start,
            "last_match_index": indexes[-1] - ref_start,
            "start_matched": indexes[0] == ref_start,
            "end_matched": indexes[-1] == ref_end - 1,
            "status": "matched" if coverage >= 0.85 else "review",
            "first_audio": first_audio,
            "last_audio": last_audio,
            "first_audio_index": ref_to_audio[indexes[0]],
            "last_audio_index": ref_to_audio[indexes[-1]],
        })

    active_indexes = [index for index, match in enumerate(matches) if match["status"] in {"matched", "review"}]
    for left_index, right_index in zip(active_indexes, active_indexes[1:]):
        left = matches[left_index]
        right = matches[right_index]
        left_last = left["last_audio"]
        right_first = right["first_audio"]
        if right_first["start"] < left_last["start"]:
            raise ValueError(f"audio word alignment goes backwards at pages {left['page']}–{right['page']}")
        boundary = (left_last["end"] + right_first["start"]) / 2
        crossing = [
            (audio_index, item)
            for audio_index, item in enumerate(transcript)
            if item["start"] < boundary < item["end"]
        ]
        left_edges = []
        right_edges = []
        for audio_index, item in crossing:
            ref_index = audio_to_ref.get(audio_index)
            if ref_index is not None and page_spans[left["page"]][0] <= ref_index < page_spans[left["page"]][1]:
                left_edges.append(item["end"])
            elif ref_index is not None and page_spans[right["page"]][0] <= ref_index < page_spans[right["page"]][1]:
                right_edges.append(item["start"])
            elif audio_index == left["last_audio_index"]:
                left_edges.append(item["end"])
            elif audio_index == right["first_audio_index"]:
                right_edges.append(item["start"])
        if left_edges and right_edges:
            raise ValueError(f"overlapping speech timestamps at pages {left['page']}–{right['page']}")
        if left_edges:
            boundary = max(left_edges)
        if right_edges:
            boundary = min(right_edges)
        if not left["start"] <= boundary <= right["end"]:
            raise ValueError(f"invalid audio boundary at pages {left['page']}–{right['page']}")
        left["end"] = boundary
        right["start"] = boundary

    for match in matches:
        match.pop("first_audio", None)
        match.pop("last_audio", None)
        match.pop("first_audio_index", None)
        match.pop("last_audio_index", None)
        if "start" in match:
            match["start"] = round(match["start"], 3)
            match["end"] = round(match["end"], 3)
    return matches


