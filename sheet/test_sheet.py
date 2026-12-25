import unittest

from sheet import evaluate


class SpreadsheetTests(unittest.TestCase):
    def test_literals_and_original_keys_are_preserved(self):
        cells = {
            "a1": "2",
            "A2": "2.5",
            "A3": "hello",
            "A4": "",
            "b1": "=A1*3",
        }
        result = evaluate(cells)
        self.assertEqual(set(result), set(cells))
        self.assertEqual(result["a1"], 2)
        self.assertIsInstance(result["a1"], int)
        self.assertEqual(result["A2"], 2.5)
        self.assertIsInstance(result["A2"], float)
        self.assertEqual(result["A3"], "hello")
        self.assertEqual(result["A4"], "")
        self.assertEqual(result["b1"], 6)

    def test_precedence_parentheses_unary_minus_and_spaces(self):
        result = evaluate(
            {
                "A1": "=2+3*4",
                "A2": "=(2+3)*4",
                "A3": "=-2*3 + 10",
                "A4": "=--5",
                "A5": "=10/2/5",
                "A6": "= 12 - 4 - 3 ",
            }
        )
        self.assertEqual(result["A1"], 14)
        self.assertEqual(result["A2"], 20)
        self.assertEqual(result["A3"], 4)
        self.assertEqual(result["A4"], 5)
        self.assertEqual(result["A5"], 1.0)
        self.assertEqual(result["A6"], 5)

    def test_missing_and_empty_cells_are_zero_in_arithmetic(self):
        result = evaluate(
            {"A1": "", "B1": "=A1+2", "B2": "=UNKNOWN99*3", "B3": "=8/UNKNOWN99"}
        )
        self.assertEqual(result["B1"], 2)
        self.assertEqual(result["B2"], 0)
        self.assertEqual(result["B3"], "#DIV/0!")

    def test_text_in_arithmetic_is_value_error(self):
        result = evaluate({"A1": "text", "B1": "=A1+1", "B2": "=-A1"})
        self.assertEqual(result["B1"], "#VALUE!")
        self.assertEqual(result["B2"], "#VALUE!")

    def test_functions_accept_expressions_and_any_case(self):
        result = evaluate(
            {
                "A1": "4",
                "B1": "=sum(1, 2*3, a1)",
                "B2": "=MiN(8, 2+1, 5)",
                "B3": "=mAx(8, 2+1, 5)",
                "B4": "=aVg(2, 4, 9)",
            }
        )
        self.assertEqual(result["B1"], 11)
        self.assertEqual(result["B2"], 3)
        self.assertEqual(result["B3"], 8)
        self.assertEqual(result["B4"], 5.0)

    def test_ranges_ignore_empty_missing_and_text_cells(self):
        result = evaluate(
            {
                "A1": "1",
                "B1": "2",
                "A2": "",
                "A3": "ignored",
                "D1": "=SUM(A1:B2)",
                "D2": "=MIN(A1:B2)",
                "D3": "=MAX(A1:B2)",
                "D4": "=AVG(A1:B2)",
                "D5": "=SUM(A1:B3)",
            }
        )
        self.assertEqual(result["D1"], 3)
        self.assertEqual(result["D2"], 1)
        self.assertEqual(result["D3"], 2)
        self.assertEqual(result["D4"], 1.5)
        self.assertEqual(result["D5"], 3)

    def test_empty_aggregates(self):
        result = evaluate(
            {
                "A1": "",
                "A2": "text",
                "B1": "=SUM(A1:A3)",
                "B2": "=MIN(A1:A3)",
                "B3": "=MAX(A1:A3)",
                "B4": "=AVG(A1:A3)",
            }
        )
        self.assertEqual(result["B1"], 0)
        self.assertEqual(result["B2"], "#VALUE!")
        self.assertEqual(result["B3"], "#VALUE!")
        self.assertEqual(result["B4"], "#VALUE!")

    def test_ranges_can_be_reversed_and_combined_with_expressions(self):
        result = evaluate(
            {"A1": "1", "A2": "2", "B1": "3", "B2": "4", "C1": "=SUM(B2:A1, 10)"}
        )
        self.assertEqual(result["C1"], 20)

    def test_division_by_zero_and_error_propagation(self):
        result = evaluate(
            {
                "A1": "=1/0",
                "A2": "=A1+5",
                "A3": "=SUM(1, A2)",
                "A4": "=SUM(A1:A2)",
            }
        )
        self.assertEqual(result["A1"], "#DIV/0!")
        self.assertEqual(result["A2"], "#DIV/0!")
        self.assertEqual(result["A3"], "#DIV/0!")
        self.assertEqual(result["A4"], "#DIV/0!")

    def test_first_error_from_left_to_right_wins(self):
        result = evaluate(
            {
                "A1": "=1/0",
                "A2": "=SUM()",
                "B1": "=A1+A2",
                "B2": "=A2+A1",
                "B3": "=SUM(A2, A1)",
                "B4": "=SUM(A1, A2)",
            }
        )
        self.assertEqual(result["B1"], "#DIV/0!")
        self.assertEqual(result["B2"], "#SYNTAX!")
        self.assertEqual(result["B3"], "#SYNTAX!")
        self.assertEqual(result["B4"], "#DIV/0!")

    def test_range_errors_are_propagated_in_reading_order(self):
        result = evaluate(
            {
                "A1": "=1/0",
                "A2": "=SUM()",
                "A3": "=1/0",
                "C1": "=SUM(A1:A2)",
                "C2": "=SUM(A2:A3)",
            }
        )
        self.assertEqual(result["C1"], "#DIV/0!")
        self.assertEqual(result["C2"], "#SYNTAX!")

    def test_error_shaped_literal_text_is_still_text(self):
        result = evaluate(
            {"A1": "#DIV/0!", "B1": "=SUM(A1:A1)", "B2": "=A1+1"}
        )
        self.assertEqual(result["A1"], "#DIV/0!")
        self.assertEqual(result["B1"], 0)
        self.assertEqual(result["B2"], "#VALUE!")

    def test_malformed_formulas_are_syntax_errors(self):
        formulas = [
            "=",
            "=1+",
            "=(1",
            "=1 2",
            "=SUM()",
            "=SUM(1,)",
            "=UNKNOWN(1)",
            "=A0",
            "=1++2",
            "=A1:B2",
            "=SUM(A1:B2+1)",
        ]
        cells = {f"A{index}": formula for index, formula in enumerate(formulas, 1)}
        result = evaluate(cells)
        for index in range(1, len(formulas) + 1):
            with self.subTest(formula=formulas[index - 1]):
                self.assertEqual(result[f"A{index}"], "#SYNTAX!")

    def test_cycles_include_members_and_dependents_only(self):
        result = evaluate(
            {
                "A1": "=B1+1",
                "B1": "=A1+1",
                "C1": "=A1+2",
                "D1": "=D1",
                "E1": "=SUM(D1:D2)",
                "F1": "40+2",
                "G1": "=F1+1",
            }
        )
        # F1 is text because it lacks '='; G1 therefore has a text operand.
        for name in ("A1", "B1", "C1", "D1", "E1"):
            self.assertEqual(result[name], "#CYCLE!")
        self.assertEqual(result["F1"], "40+2")
        self.assertEqual(result["G1"], "#VALUE!")

    def test_independent_cells_still_compute_next_to_a_cycle(self):
        result = evaluate({"A1": "=A1", "B1": "=6*7"})
        self.assertEqual(result["A1"], "#CYCLE!")
        self.assertEqual(result["B1"], 42)

    def test_chain_of_five_thousand_cells(self):
        cells = {"A1": "0"}
        for row in range(2, 5001):
            cells[f"A{row}"] = f"=A{row - 1}+1"
        result = evaluate(cells)
        self.assertEqual(len(result), 5000)
        self.assertEqual(result["A1"], 0)
        self.assertEqual(result["A2"], 1)
        self.assertEqual(result["A5000"], 4999)


if __name__ == "__main__":
    unittest.main()
