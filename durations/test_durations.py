"""Tests for durations.minutes. Run with: python3 test_durations.py"""


import unittest

from durations import minutes


class Accepted(unittest.TestCase):

    def check(self, text, expected):
        self.assertEqual(minutes(text), expected)

    def test_bare_minutes(self):
        self.check("90", 90)

    def test_minutes_with_unit(self):
        self.check("90 min", 90)

    def test_minutes_with_unit_variants(self):
        self.check("  90 MIN ", 90)
        self.check("90min", 90)
        self.check("25 Min", 25)

    def test_hours_only(self):
        self.check("1h", 60)

    def test_hours_upper_case_and_spaces(self):
        self.check(" 1 H ", 60)

    def test_hours_and_minutes(self):
        self.check("1h30", 90)

    def test_hours_and_minutes_with_spaces(self):
        self.check("1 h 05", 65)

    def test_hours_and_minutes_upper_case(self):
        self.check("1H30", 90)

    def test_hours_and_minutes_zero(self):
        self.check("2h00", 120)

    def test_clock_form(self):
        self.check("2:15", 135)

    def test_clock_form_upper_case_and_spaces(self):
        self.check("  10:30  ", 630)

    def test_decimal_hours_dot(self):
        self.check("1.5h", 90)

    def test_decimal_hours_comma_and_spaces(self):
        self.check("1,5 h", 90)

    def test_decimal_hours_upper_case(self):
        self.check("0,25H", 15)

    def test_more_than_ten_hours(self):
        self.check("12h", 720)
        self.check("100", 100)


class Rejected(unittest.TestCase):

    def check_bad(self, text):
        with self.assertRaises(ValueError):
            minutes(text)

    def test_empty(self):
        self.check_bad("")

    def test_spaces_only(self):
        self.check_bad("   ")

    def test_lone_unit(self):
        self.check_bad("h")
        self.check_bad("min")

    def test_minutes_out_of_range_after_hours(self):
        self.check_bad("1h75")

    def test_minutes_out_of_range_in_clock(self):
        self.check_bad("2:60")

    def test_negative(self):
        self.check_bad("-5")
        self.check_bad("-1h30")

    def test_words(self):
        self.check_bad("tomorrow")

    def test_fractional_hours_with_extra_minutes(self):
        self.check_bad("1.5h30")

    def test_not_a_whole_number_of_minutes(self):
        self.check_bad("0.001h")

    def test_bare_decimal(self):
        self.check_bad("1.5")

    def test_lone_colon_form(self):
        self.check_bad(":")

    def test_not_text(self):
        self.check_bad(90)


if __name__ == "__main__":
    unittest.main()
