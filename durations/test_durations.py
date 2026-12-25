import unittest

from durations import minutes


class MinutesTests(unittest.TestCase):
    def test_supported_durations(self):
        cases = {
            "90": 90,
            "90 min": 90,
            "1h": 60,
            "1h30": 90,
            "1 h 05": 65,
            "2:15": 135,
            "1.5h": 90,
            "1,5 h": 90,
        }
        for text, expected in cases.items():
            with self.subTest(text=text):
                self.assertEqual(minutes(text), expected)

    def test_case_and_surrounding_spaces_are_accepted(self):
        cases = {
            "  90 MIN  ": 90,
            "\t1H\n": 60,
            " 1 H 05 ": 65,
            " 2:15 ": 135,
            " 1,5 H ": 90,
        }
        for text, expected in cases.items():
            with self.subTest(text=text):
                self.assertEqual(minutes(text), expected)

    def test_decimal_hours_can_produce_other_whole_minutes(self):
        self.assertEqual(minutes("1.25h"), 75)
        self.assertEqual(minutes("0,1 h"), 6)

    def test_invalid_durations_raise_value_error(self):
        cases = [
            "",
            "   ",
            "h",
            "1h75",
            "1h60",
            "2:60",
            "-5",
            "tomorrow",
            "1.5",
            "1h30min",
            "1.2.3h",
            "1.01h",
            None,
            90,
        ]
        for text in cases:
            with self.subTest(text=text):
                with self.assertRaises(ValueError):
                    minutes(text)


if __name__ == "__main__":
    unittest.main()
