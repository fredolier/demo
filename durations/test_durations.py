import unittest
from durations import minutes


class T(unittest.TestCase):
    def test_ok(self):
        for s, v in [("90", 90), ("90 min", 90), ("1h", 60), ("1h30", 90),
                     ("1 h 05", 65), ("2:15", 135), ("1.5h", 90), ("1,5 h", 90),
                     (" 1H30 ", 90), ("90 MIN", 90), ("2 : 15", 135),
                     ("0.25h", 15), ("0", 0)]:
            self.assertEqual(minutes(s), v, s)

    def test_bad(self):
        for s in ["", "h", "1h75", "2:60", "-5", "tomorrow", "  ", "1:5",
                  "1.5", "1h 2h", None]:
            with self.assertRaises(ValueError, msg=repr(s)):
                minutes(s)


if __name__ == "__main__":
    unittest.main()
