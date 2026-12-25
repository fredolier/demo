import unittest

from durations import minutes


class MinutesTest(unittest.TestCase):
    def test_plain_minutes(self):
        self.assertEqual(minutes("90"), 90)
        self.assertEqual(minutes("0"), 0)

    def test_minutes_with_unit(self):
        self.assertEqual(minutes("90 min"), 90)
        self.assertEqual(minutes("90min"), 90)
        self.assertEqual(minutes("90 MIN"), 90)

    def test_hours(self):
        self.assertEqual(minutes("1h"), 60)
        self.assertEqual(minutes("2 H"), 120)

    def test_hours_and_minutes(self):
        self.assertEqual(minutes("1h30"), 90)
        self.assertEqual(minutes("1 h 05"), 65)
        self.assertEqual(minutes("1h05"), 65)
        self.assertEqual(minutes("1 h 30"), 90)

    def test_hours_and_minutes_with_colon(self):
        self.assertEqual(minutes("2:15"), 135)
        self.assertEqual(minutes("2:05"), 125)
        self.assertEqual(minutes("0:45"), 45)

    def test_decimal_hours(self):
        self.assertEqual(minutes("1.5h"), 90)
        self.assertEqual(minutes("1,5 h"), 90)
        self.assertEqual(minutes("1.25 h"), 75)
        self.assertEqual(minutes("0,5h"), 30)

    def test_spaces_and_upper_case_around(self):
        self.assertEqual(minutes("  90 min  "), 90)
        self.assertEqual(minutes(" 1 H 05 "), 65)
        self.assertEqual(minutes(" 1,5 H "), 90)
        self.assertEqual(minutes("\t2:15\n"), 135)

    def test_refused_forms(self):
        for text in ["", "   ", "h", "min", ":", "1h75", "2:60", "1h60", "-5",
                     "tomorrow", "abc", "1.5", "1,5", "1h30min", "1h 30 5",
                     "::", "1.5.5h", "1h-5", "+5", "90 minutes"]:
            with self.subTest(text=text):
                with self.assertRaises(ValueError):
                    minutes(text)

    def test_decimal_hours_not_a_whole_number_of_minutes(self):
        with self.assertRaises(ValueError):
            minutes("1.33h")
        with self.assertRaises(ValueError):
            minutes("0,12 h")


if __name__ == "__main__":
    unittest.main()
