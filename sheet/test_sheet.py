"""Tests for the small spreadsheet engine.

Run from this folder with: python3 test_sheet.py
"""

import unittest

from sheet import evaluate


def value(cells, key):
    return evaluate(cells)[key]


class ConstantCells(unittest.TestCase):

    def test_integer(self):
        self.assertEqual(value({"A1": "2"}, "A1"), 2)
        self.assertIsInstance(value({"A1": "2"}, "A1"), int)

    def test_float(self):
        self.assertEqual(value({"A1": "2.5"}, "A1"), 2.5)
        self.assertIsInstance(value({"A1": "2.5"}, "A1"), float)

    def test_text_is_returned_as_is(self):
        self.assertEqual(value({"A1": "hello"}, "A1"), "hello")
        self.assertEqual(value({"A1": "2x"}, "A1"), "2x")
        self.assertEqual(value({"A1": "-"}, "A1"), "-")

    def test_empty_string(self):
        self.assertEqual(value({"A1": ""}, "A1"), "")

    def test_keys_are_preserved(self):
        out = evaluate({"A1": "1", "B2": "x"})
        self.assertEqual(sorted(out.keys()), ["A1", "B2"])

    def test_empty_sheet(self):
        self.assertEqual(evaluate({}), {})


class Formulas(unittest.TestCase):

    def test_simple_arithmetic(self):
        self.assertEqual(value({"A1": "=1+2"}, "A1"), 3)

    def test_precedence(self):
        self.assertEqual(value({"A1": "=2+3*4"}, "A1"), 14)

    def test_parentheses(self):
        self.assertEqual(value({"A1": "=(2+3)*4"}, "A1"), 20)

    def test_unary_minus(self):
        self.assertEqual(value({"A1": "=-2+3"}, "A1"), 1)
        self.assertEqual(value({"A1": "=2*-3"}, "A1"), -6)
        self.assertEqual(value({"A1": "=-(1+2)"}, "A1"), -3)

    def test_division(self):
        self.assertEqual(value({"A1": "=7/2"}, "A1"), 3.5)
        self.assertEqual(value({"A1": "=4/2"}, "A1"), 2)

    def test_int_result_stays_int(self):
        self.assertIsInstance(value({"A1": "=2*3"}, "A1"), int)

    def test_spaces_are_ignored(self):
        self.assertEqual(value({"A1": "= 2 + 3 * 2 "}, "A1"), 8)
        self.assertEqual(value({"A1": "= sum ( 1 , 2 )"}, "A1"), 3)

    def test_cell_reference_any_case(self):
        self.assertEqual(value({"A1": "2", "B1": "=a1*3"}, "B1"), 6)
        self.assertEqual(value({"a1": "2", "B1": "=A1*3"}, "B1"), 6)

    def test_chained_references(self):
        cells = {"A1": "2", "A2": "=A1*3", "A3": "=A2+A1"}
        out = evaluate(cells)
        self.assertEqual(out["A2"], 6)
        self.assertEqual(out["A3"], 8)

    def test_formula_of_number_and_reference(self):
        self.assertEqual(value({"A1": "2", "B1": "=A1*3"}, "B1"), 6)


class MissingAndEmptyCells(unittest.TestCase):

    def test_missing_counts_as_zero_in_arithmetic(self):
        self.assertEqual(value({"B1": "=A1+1"}, "B1"), 1)

    def test_empty_counts_as_zero_in_arithmetic(self):
        self.assertEqual(value({"A1": "", "B1": "=A1*2"}, "B1"), 0)


class Functions(unittest.TestCase):

    def test_sum_range(self):
        cells = {"A1": "1", "A2": "2", "A3": "3", "A4": "=SUM(A1:A3)"}
        self.assertEqual(value(cells, "A4"), 6)

    def test_sum_mixed_arguments(self):
        cells = {"A1": "1", "B1": "2", "C1": "=SUM(A1:B1, 10)"}
        self.assertEqual(value(cells, "C1"), 13)

    def test_sum_of_nothing_is_zero(self):
        self.assertEqual(value({"A1": "=SUM(B1:B3)"}, "A1"), 0)

    def test_min_max_avg(self):
        cells = {
            "A1": "3", "A2": "1", "A3": "2",
            "B1": "=MIN(A1:A3)", "B2": "=MAX(A1:A3)", "B3": "=AVG(A1:A3)",
        }
        out = evaluate(cells)
        self.assertEqual(out["B1"], 1)
        self.assertEqual(out["B2"], 3)
        self.assertEqual(out["B3"], 2)

    def test_avg_gives_float(self):
        cells = {"A1": "1", "A2": "2", "A3": "=AVG(A1:A2)"}
        self.assertEqual(value(cells, "A3"), 1.5)

    def test_min_max_avg_of_nothing(self):
        cells = {"B1": "=MIN(C1:C2)", "B2": "=MAX(C1:C2)", "B3": "=AVG(C1:C2)"}
        out = evaluate(cells)
        self.assertEqual(out["B1"], "#VALUE!")
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#VALUE!")

    def test_range_ignores_text_empty_and_missing(self):
        cells = {"A1": "x", "A2": "", "A3": "4", "B1": "=SUM(A1:A5)"}
        self.assertEqual(value(cells, "B1"), 4)

    def test_range_ignores_text_for_min(self):
        cells = {"A1": "x", "A2": "2", "A3": "5", "A4": "=MIN(A1:A3)"}
        self.assertEqual(value(cells, "A4"), 2)

    def test_function_names_any_case(self):
        cells = {"A1": "1", "A2": "2", "A3": "=sum(a1:a2)", "A4": "=Max(1, 5)"}
        out = evaluate(cells)
        self.assertEqual(out["A3"], 3)
        self.assertEqual(out["A4"], 5)

    def test_expression_arguments(self):
        self.assertEqual(value({"A1": "=SUM(1+1, 2*3)"}, "A1"), 8)

    def test_reversed_range(self):
        cells = {"A1": "1", "A2": "2", "A3": "=SUM(A2:A1)"}
        self.assertEqual(value(cells, "A3"), 3)


class Errors(unittest.TestCase):

    def test_division_by_zero(self):
        self.assertEqual(value({"A1": "=1/0"}, "A1"), "#DIV/0!")

    def test_text_in_arithmetic(self):
        cells = {"A1": "hello", "B1": "=A1+1", "B2": "=-A1", "B3": "=A1*2"}
        out = evaluate(cells)
        self.assertEqual(out["B1"], "#VALUE!")
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#VALUE!")

    def test_sum_of_text_expression(self):
        cells = {"A1": "hello", "B1": "=SUM(A1)"}
        self.assertEqual(value(cells, "B1"), "#VALUE!")

    def test_bare_reference_to_text_returns_text(self):
        self.assertEqual(value({"A1": "hello", "B1": "=A1"}, "B1"), "hello")

    def test_syntax_errors(self):
        for formula in ("=2+", "=", "=A1 B2", "=FOO(1)", "=A1:B2", "=1..2",
                        "=SUM()", "=SUM(A1:2)", "=(1", "=*2"):
            self.assertEqual(value({"A1": formula}, "A1"), "#SYNTAX!", formula)

    def test_self_reference_is_a_cycle(self):
        self.assertEqual(value({"A1": "=A1+1"}, "A1"), "#CYCLE!")

    def test_two_cell_cycle(self):
        cells = {"A1": "=B1", "B1": "=A1"}
        out = evaluate(cells)
        self.assertEqual(out["A1"], "#CYCLE!")
        self.assertEqual(out["B1"], "#CYCLE!")

    def test_dependency_on_cycle(self):
        cells = {"A1": "=B1", "B1": "=A1", "C1": "=A1+1"}
        out = evaluate(cells)
        self.assertEqual(out["C1"], "#CYCLE!")

    def test_cycle_through_range(self):
        cells = {"A1": "=SUM(B1:B2)", "B1": "=A1", "B2": "1"}
        out = evaluate(cells)
        self.assertEqual(out["A1"], "#CYCLE!")
        self.assertEqual(out["B1"], "#CYCLE!")
        self.assertEqual(out["B2"], 1)

    def test_error_propagates_through_reference(self):
        cells = {"A1": "=1/0", "B1": "=A1+1"}
        self.assertEqual(value(cells, "B1"), "#DIV/0!")

    def test_syntax_error_propagates(self):
        cells = {"A1": "=2+", "B1": "=A1*2"}
        self.assertEqual(value(cells, "B1"), "#SYNTAX!")

    def test_error_in_range_propagates(self):
        cells = {"A1": "=1/0", "A2": "2", "A3": "=SUM(A1:A2)"}
        self.assertEqual(value(cells, "A3"), "#DIV/0!")

    def test_first_error_from_left_to_right(self):
        cells = {
            "A1": "=1/0", "B1": "text",
            "C1": "=A1+B1", "D1": "=B1+A1",
        }
        out = evaluate(cells)
        self.assertEqual(out["C1"], "#DIV/0!")
        self.assertEqual(out["D1"], "#VALUE!")

    def test_cycle_wins_over_other_errors(self):
        cells = {"A1": "=B1", "B1": "=A1", "C1": "=C1/0"}
        out = evaluate(cells)
        self.assertEqual(out["A1"], "#CYCLE!")
        self.assertEqual(out["B1"], "#CYCLE!")
        self.assertEqual(out["C1"], "#CYCLE!")


class LongChain(unittest.TestCase):

    def test_chain_of_5000_cells(self):
        cells = {"A1": "1"}
        for i in range(2, 5001):
            cells["A%d" % i] = "=A%d+1" % (i - 1)
        out = evaluate(cells)
        self.assertEqual(out["A1"], 1)
        self.assertEqual(out["A2500"], 2500)
        self.assertEqual(out["A5000"], 5000)

    def test_long_chain_through_function(self):
        cells = {"A1": "1"}
        for i in range(2, 3001):
            cells["A%d" % i] = "=SUM(A%d, 1)" % (i - 1)
        out = evaluate(cells)
        self.assertEqual(out["A3000"], 3000)


if __name__ == "__main__":
    unittest.main()
