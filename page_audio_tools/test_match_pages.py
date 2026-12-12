import unittest

from auto_cut import match_pages, words


class MatchPagesTests(unittest.TestCase):
    def test_common_recognizer_spellings_map_to_book_names(self):
        self.assertEqual(words("Guan Yin Ba-Jay"), ["guanyin", "bajie"])

    def test_cross_page_sentence_is_split_at_page_boundary(self):
        pages = [
            {"page": 1, "text": "This is the first", "tokens": words("This is the first"), "duplicate_of": None, "cover": False},
            {"page": 2, "text": "sentence. Next one.", "tokens": words("sentence. Next one."), "duplicate_of": None, "cover": False},
        ]
        transcript = [
            {"text": token, "start": index * 0.5, "end": index * 0.5 + 0.3}
            for index, token in enumerate(words("This is the first sentence Next one"))
        ]

        result = match_pages(pages, transcript, padding=0.2)

        self.assertEqual([page["text"] for page in pages], ["This is the first", "sentence. Next one."])
        self.assertLessEqual(result[0]["end"], result[1]["start"])
        self.assertAlmostEqual(result[0]["end"], result[1]["start"])

    def test_page_padding_does_not_create_audio_overlap(self):
        pages = [
            {"page": 1, "text": "First page.", "tokens": words("First page."), "duplicate_of": None, "cover": False},
            {"page": 2, "text": "Second page.", "tokens": words("Second page."), "duplicate_of": None, "cover": False},
        ]
        transcript = [
            {"text": token, "start": index * 1.0, "end": index * 1.0 + 0.4}
            for index, token in enumerate(words("First page Second page"))
        ]

        result = match_pages(pages, transcript, padding=0.5)

        self.assertLessEqual(result[0]["end"], result[1]["start"])

    def test_compound_page_word_is_not_split_between_audio_clips(self):
        pages = [
            {"page": 1, "text": "We should return to the Thunderclap", "tokens": words("We should return to the Thunderclap"), "duplicate_of": None, "cover": False},
            {"page": 2, "text": "Monastery said the guard", "tokens": words("Monastery said the guard"), "duplicate_of": None, "cover": False},
        ]
        heard = "we should return to the thunder clap monastery said the guard".split()
        transcript = [
            {"text": token, "start": index * 0.5, "end": index * 0.5 + 0.3}
            for index, token in enumerate(heard)
        ]

        result = match_pages(pages, transcript, padding=0.2)

        self.assertAlmostEqual(result[0]["end"], 3.4)
        self.assertEqual(result[0]["end"], result[1]["start"])


if __name__ == "__main__":
    unittest.main()
