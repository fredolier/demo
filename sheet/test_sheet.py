"""Tests for sheet.evaluate.  Run from this folder:

    python3 test_sheet.py
"""

import unittest

from sheet import evaluate


class TestValues(unittest.TestCase):
    def test_numbers_and_text(self):
        out = evaluate({"A1": "2", "A2": "2.5", "A3": "hello", "A4": ""})
        self.assertEqual(out["A1"], 2)
        self.assertEqual(out["A2"], 2.5)
        self.assertEqual(out["A3"], "hello")
        self.assertEqual(out["A4"], "")
        self.assertIsInstance(out["A1"], int)
        self.assertIsInstance(out["A2"], float)

    def test_text_is_returned_as_typed(self):
        out = evaluate({"A1": "  hi ", "A2": "002 x", "A3": "a1"})
        self.assertEqual(out["A1"], "  hi ")
        self.assertEqual(out["A2"], "002 x")
        self.assertEqual(out["A3"], "a1")

    def test_bare_reference_keeps_the_text(self):
        out = evaluate({"A1": "hi", "B1": "=A1", "C1": "=B1+1"})
        self.assertEqual(out["B1"], "hi")
        self.assertEqual(out["C1"], "#VALUE!")

    def test_same_keys(self):
        cells = {"A1": "1", "B2": "=A1", "Z9": ""}
        out = evaluate(cells)
        self.assertEqual(sorted(out), sorted(cells))
        self.assertEqual(evaluate({}), {})

    def test_input_is_not_changed(self):
        cells = {"A1": "2", "B1": "=A1*3"}
        evaluate(cells)
        self.assertEqual(cells, {"A1": "2", "B1": "=A1*3"})


class TestArithmetic(unittest.TestCase):
    def test_precedence_and_parentheses(self):
        out = evaluate({
            "A1": "=2+3*4",
            "A2": "=(2+3)*4",
            "A3": "=10-4-3",
            "A4": "=100/10/2",
            "A5": "=1+2*3-4/2",
        })
        self.assertEqual(out["A1"], 14)
        self.assertEqual(out["A2"], 20)
        self.assertEqual(out["A3"], 3)
        self.assertEqual(out["A4"], 5)
        self.assertEqual(out["A5"], 5)

    def test_unary_minus(self):
        out = evaluate({
            "A1": "=-3",
            "A2": "=-3+1",
            "A3": "=2*-3",
            "A4": "=-(2+3)",
            "A5": "=-(-4)",
            "A6": "=+7",
            "A7": "=3--2",
        })
        self.assertEqual(out["A1"], -3)
        self.assertEqual(out["A2"], -2)
        self.assertEqual(out["A3"], -6)
        self.assertEqual(out["A4"], -5)
        self.assertEqual(out["A5"], 4)
        self.assertEqual(out["A6"], 7)
        self.assertEqual(out["A7"], 5)

    def test_spaces_are_ignored(self):
        out = evaluate({"A1": "2", "B1": "= A1 * 3 + SUM( 1 , 2 )"})
        self.assertEqual(out["B1"], 9)

    def test_decimals(self):
        out = evaluate({"A1": "0.5", "B1": "=A1*3", "C1": "=1/4"})
        self.assertEqual(out["B1"], 1.5)
        self.assertEqual(out["C1"], 0.25)

    def test_references_any_case(self):
        out = evaluate({"a1": "2", "B1": "=A1*3", "C1": "=a1+b1"})
        self.assertEqual(out["B1"], 6)
        self.assertEqual(out["C1"], 8)

    def test_uppercase_reference_to_lowercase_cell(self):
        out = evaluate({"a1": "4", "B1": "=A1+1"})
        self.assertEqual(out["B1"], 5)

    def test_chain(self):
        out = evaluate({"A1": "2", "A2": "=A1*3", "A3": "=A2+A1", "A4": "=A3*2"})
        self.assertEqual(out["A2"], 6)
        self.assertEqual(out["A3"], 8)
        self.assertEqual(out["A4"], 16)

    def test_missing_and_empty_count_as_zero(self):
        out = evaluate({
            "A1": "",
            "B1": "=A1+5",
            "B2": "=Z99+5",
            "B3": "=A1*3",
            "B4": "=A1-A2",
        })
        self.assertEqual(out["B1"], 5)
        self.assertEqual(out["B2"], 5)
        self.assertEqual(out["B3"], 0)
        self.assertEqual(out["B4"], 0)


class TestFunctions(unittest.TestCase):
    def test_sum_over_range(self):
        out = evaluate({
            "A1": "1", "A2": "2", "A3": "3", "A4": "4",
            "B1": "=SUM(A1:A4)",
        })
        self.assertEqual(out["B1"], 10)

    def test_min_max_avg(self):
        out = evaluate({
            "A1": "4", "A2": "8", "A3": "2", "A4": "6",
            "B1": "=MIN(A1:A4)",
            "B2": "=MAX(A1:A4)",
            "B3": "=AVG(A1:A4)",
        })
        self.assertEqual(out["B1"], 2)
        self.assertEqual(out["B2"], 8)
        self.assertEqual(out["B3"], 5)

    def test_names_in_any_case(self):
        out = evaluate({
            "A1": "1", "A2": "3",
            "B1": "=sum(a1:a2)",
            "B2": "=Min(A1:A2)",
            "B3": "=max(A1:A2)",
            "B4": "=AvG(A1:A2)",
        })
        self.assertEqual(out["B1"], 4)
        self.assertEqual(out["B2"], 1)
        self.assertEqual(out["B3"], 3)
        self.assertEqual(out["B4"], 2)

    def test_expressions_as_arguments(self):
        out = evaluate({
            "A1": "2", "A2": "3",
            "B1": "=SUM(A1*2, A2+1, 10)",
            "B2": "=MAX(A1, A2*10)",
            "B3": "=MIN(-1, A1)",
            "B4": "=AVG(1, 2, 3)",
            "B5": "=SUM(A1:A2, A2*2)",
        })
        self.assertEqual(out["B1"], 18)
        self.assertEqual(out["B2"], 30)
        self.assertEqual(out["B3"], -1)
        self.assertEqual(out["B4"], 2)
        self.assertEqual(out["B5"], 11)

    def test_range_is_rectangular(self):
        out = evaluate({
            "A1": "1", "B1": "2",
            "A2": "4", "B2": "8",
            "C1": "=SUM(A1:B2)",
            "C2": "=AVG(A1:B2)",
            "C3": "=MAX(B2:A1)",
        })
        self.assertEqual(out["C1"], 15)
        self.assertEqual(out["C2"], 3.75)
        self.assertEqual(out["C3"], 8)

    def test_range_ignores_empty_text_and_missing(self):
        out = evaluate({
            "A1": "2", "A2": "text", "A3": "", "A5": "4",
            "B1": "=SUM(A1:A6)",
            "B2": "=MIN(A1:A6)",
            "B3": "=MAX(A1:A6)",
            "B4": "=AVG(A1:A6)",
        })
        self.assertEqual(out["B1"], 6)
        self.assertEqual(out["B2"], 2)
        self.assertEqual(out["B3"], 4)
        self.assertEqual(out["B4"], 3)

    def test_range_may_name_only_empty_and_text(self):
        out = evaluate({
            "A1": "", "A2": "text",
            "B1": "=SUM(A1:A2)",
            "B2": "=MIN(A1:A2)",
            "B3": "=MAX(A1:A2)",
            "B4": "=AVG(A1:A2)",
        })
        self.assertEqual(out["B1"], 0)
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#VALUE!")
        self.assertEqual(out["B4"], "#VALUE!")

    def test_empty_range(self):
        out = evaluate({
            "B1": "=SUM(Z1:Z9)",
            "B2": "=MIN(Z1:Z9)",
            "B3": "=MAX(Z1:Z9)",
            "B4": "=AVG(Z1:Z9)",
        })
        self.assertEqual(out["B1"], 0)
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#VALUE!")
        self.assertEqual(out["B4"], "#VALUE!")

    def test_one_argument_is_enough(self):
        out = evaluate({"A1": "=SUM(7)", "A2": "=MIN(7)", "A3": "=AVG(7)"})
        self.assertEqual(out["A1"], 7)
        self.assertEqual(out["A2"], 7)
        self.assertEqual(out["A3"], 7)

    def test_empty_cell_as_expression_argument_counts_as_zero(self):
        out = evaluate({"A1": "", "B1": "=SUM(A1, 5)", "B2": "=AVG(A1, 5)"})
        self.assertEqual(out["B1"], 5)
        self.assertEqual(out["B2"], 2.5)

    def test_range_holds_formula_cells(self):
        out = evaluate({"A1": "2", "A2": "=A1*2", "B1": "=SUM(A1:A2)", "B2": "=AVG(A1:A2)"})
        self.assertEqual(out["B1"], 6)
        self.assertEqual(out["B2"], 3)

    def test_nested_functions(self):
        out = evaluate({
            "A1": "2", "A2": "5",
            "B1": "=SUM(A1, MAX(A2, 3))",
            "B2": "=MAX(SUM(1, 2), 4)",
            "B3": "=AVG(MIN(A1:A2), MAX(A1:A2))",
        })
        self.assertEqual(out["B1"], 7)
        self.assertEqual(out["B2"], 4)
        self.assertEqual(out["B3"], 3.5)

    def test_function_uses_cells_in_error(self):
        out = evaluate({
            "A1": "=1/0", "A2": "3",
            "B1": "=SUM(A1:A2)",
            "B2": "=MAX(A1, A2)",
        })
        self.assertEqual(out["B1"], "#DIV/0!")
        self.assertEqual(out["B2"], "#DIV/0!")


class TestErrors(unittest.TestCase):
    def test_division_by_zero(self):
        out = evaluate({"A1": "0", "B1": "=1/A1", "B2": "=1/0", "B3": "=5/2"})
        self.assertEqual(out["B1"], "#DIV/0!")
        self.assertEqual(out["B2"], "#DIV/0!")
        self.assertEqual(out["B3"], 2.5)

    def test_text_in_arithmetic(self):
        out = evaluate({"A1": "hello", "B1": "=A1+1", "B2": "=-A1", "B3": "=SUM(A1)"})
        self.assertEqual(out["B1"], "#VALUE!")
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#VALUE!")

    def test_syntax(self):
        for text in ["=", "=1+", "=*3", "=(1+2", "=1 2", "=SUM()", "=FOO(1)",
                     "=A1:", "=SUM(A1:)", "=1)", "=SUM(1,)", "=A1 B1"]:
            out = evaluate({"A1": "1", "B1": text})
            self.assertEqual(out["B1"], "#SYNTAX!", text)

    def test_bare_number_reference(self):
        out = evaluate({"A1": "7", "B1": "=A1", "C1": "=A1+B1"})
        self.assertEqual(out["B1"], 7)
        self.assertEqual(out["C1"], 14)

    def test_too_deeply_nested_is_a_syntax_error(self):
        cases = {
            "A1": "=" + "(" * 2000 + "1" + ")" * 2000,
            "B1": "=" + "SUM(" * 2000 + "1" + ")" * 2000,
        }
        out = evaluate({"A1": cases["A1"], "B1": cases["B1"],
                        "C1": "=A1+1", "D1": "=1+1"})
        self.assertEqual(out["A1"], "#SYNTAX!")
        self.assertEqual(out["B1"], "#SYNTAX!")
        self.assertEqual(out["C1"], "#SYNTAX!")
        self.assertEqual(out["D1"], 2)

    def test_syntax_error_spreads(self):
        out = evaluate({"A1": "=1+", "B1": "=A1*2", "C1": "=SUM(A1:A1)"})
        self.assertEqual(out["B1"], "#SYNTAX!")
        self.assertEqual(out["C1"], "#SYNTAX!")

    def test_error_spreads_through_cells(self):
        out = evaluate({
            "A1": "=1/0",
            "A2": "=A1+1",
            "A3": "=A2*2",
            "A4": "=SUM(A3:A3)",
        })
        for name in ("A2", "A3", "A4"):
            self.assertEqual(out[name], "#DIV/0!", name)

    def test_first_error_from_left_to_right(self):
        out = evaluate({
            "A1": "=1/0",       # #DIV/0!
            "A2": "text",       # #VALUE! in arithmetic
            "B1": "=A1+A2",
            "B2": "=A2+A1",
            "B3": "=SUM(A1, A2)",
            "B4": "=SUM(A2, A1)",
        })
        self.assertEqual(out["B1"], "#DIV/0!")
        self.assertEqual(out["B2"], "#VALUE!")
        self.assertEqual(out["B3"], "#DIV/0!")
        self.assertEqual(out["B4"], "#VALUE!")

    def test_first_error_in_a_range(self):
        out = evaluate({
            "A1": "1", "B1": "=1/0", "C1": "text",
            "A2": "=SUM(A1:C1)",
            "A3": "=SUM(A1:B1)",
        })
        self.assertEqual(out["A2"], "#DIV/0!")
        self.assertEqual(out["A3"], "#DIV/0!")

    def test_cycle_two_cells(self):
        out = evaluate({"A1": "=B1+1", "B1": "=A1+1", "C1": "=A1*2", "D1": "5"})
        self.assertEqual(out["A1"], "#CYCLE!")
        self.assertEqual(out["B1"], "#CYCLE!")
        self.assertEqual(out["C1"], "#CYCLE!")
        self.assertEqual(out["D1"], 5)

    def test_cycle_self(self):
        out = evaluate({"A1": "=A1+1", "B1": "=SUM(A1:A2)"})
        self.assertEqual(out["A1"], "#CYCLE!")
        self.assertEqual(out["B1"], "#CYCLE!")

    def test_cycle_three_cells(self):
        out = evaluate({
            "A1": "=C1", "B1": "=A1", "C1": "=B1",
            "D1": "=B1+1", "E1": "=D1+1", "F1": "=1+1",
        })
        for name in ("A1", "B1", "C1", "D1", "E1"):
            self.assertEqual(out[name], "#CYCLE!", name)
        self.assertEqual(out["F1"], 2)

    def test_cycle_through_a_range(self):
        out = evaluate({"A1": "1", "A2": "=SUM(A1:A3)", "A3": "=A2"})
        self.assertEqual(out["A2"], "#CYCLE!")
        self.assertEqual(out["A3"], "#CYCLE!")
        self.assertEqual(out["A1"], 1)

    def test_number_typed_like_an_error_is_text(self):
        out = evaluate({"A1": "#DIV/0!", "B1": "=A1+1"})
        self.assertEqual(out["A1"], "#DIV/0!")
        self.assertEqual(out["B1"], "#VALUE!")


class TestLongChain(unittest.TestCase):
    def test_chain_of_5000_cells(self):
        cells = {"A1": "1"}
        for i in range(2, 5001):
            cells["A%d" % i] = "=A%d+1" % (i - 1)
        out = evaluate(cells)
        self.assertEqual(out["A2"], 2)
        self.assertEqual(out["A2500"], 2500)
        self.assertEqual(out["A5000"], 5000)

    def test_long_chain_backwards(self):
        cells = {"A5000": "0"}
        for i in range(4999, 0, -1):
            cells["A%d" % i] = "=A%d+1" % (i + 1)
        out = evaluate(cells)
        self.assertEqual(out["A1"], 4999)

    def test_long_formula(self):
        text = "=" + "+".join(["1"] * 5000)
        out = evaluate({"A1": text})
        self.assertEqual(out["A1"], 5000)

    def test_wide_range(self):
        cells = dict(("A%d" % i, "1") for i in range(1, 1001))
        cells["B1"] = "=SUM(A1:A1000)"
        cells["B2"] = "=AVG(A1:A1000)"
        out = evaluate(cells)
        self.assertEqual(out["B1"], 1000)
        self.assertEqual(out["B2"], 1)


if __name__ == "__main__":
    unittest.main()
