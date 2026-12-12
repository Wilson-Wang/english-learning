"""Source timestamps corrected after reviewing the surrounding narration."""

STARTS = {
    (3, 3): 14.50, (10, 3): 11.32, (13, 3): 12.40, (21, 2): 13.84,
    (28, 3): 14.82, (39, 3): 11.60, (40, 3): 18.70, (41, 2): 12.73,
    (54, 2): 13.09, (68, 3): 13.66, (73, 3): 12.40, (81, 3): 13.58,
    (88, 3): 11.60,
    (43, 3): 12.00, (49, 2): 13.68,
}

ENDS = {
    (21, 11): 284.54, (41, 11): 311.30, (46, 13): 314.40, (49, 11): 281.22,
    (81, 13): 307.04, (91, 13): 324.14,
}

# Keys identify the PDF page before the shared cut.
SHARED = {
    (6, 7): 185.728, (13, 8): 211.76, (22, 6): 136.28, (23, 10): 279.80,
    (24, 6): 124.46, (38, 3): 39.16, (38, 10): 250.63, (45, 5): 87.58,
    (46, 7): 146.74, (47, 5): 94.80, (48, 6): 123.613, (51, 10): 252.30,
    (60, 11): 253.420, (62, 10): 242.22, (64, 6): 127.820, (64, 11): 268.08,
    (70, 11): 251.80,
    (71, 10): 235.66,
    (73, 4): 69.57, (74, 2): 42.58, (77, 8): 172.04, (81, 4): 63.21,
    (83, 10): 235.60, (86, 4): 66.60, (86, 6): 131.94, (93, 9): 270.140,
    (96, 5): 100.68,
    (106, 12): 306.17, (107, 12): 295.54, (108, 8): 197.07,
}


def apply_reviewed_boundaries(episode, matches):
    active = [item for item in matches if 'start' in item]
    if not active:
        return
    first, last = active[0], active[-1]
    first_key, last_key = (episode, first['page']), (episode, last['page'])
    if first_key in STARTS:
        first['start'] = STARTS[first_key]
    if last_key in ENDS:
        last['end'] = ENDS[last_key]
    for left, right in zip(active, active[1:]):
        key = (episode, left['page'])
        if key in SHARED:
            left['end'] = right['start'] = SHARED[key]
    for item in active:
        if item['start'] >= item['end']:
            raise ValueError(f"invalid reviewed clip: episode {episode}, page {item['page']}")
