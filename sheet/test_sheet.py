import unittest
from sheet import evaluate


class T(unittest.TestCase):
    def test_basic(self):
        r = evaluate({"A1": "2", "B1": "=A1*3", "C1": "2.5", "D1": "hi", "E1": ""})
        self.assertEqual(r, {"A1": 2, "B1": 6, "C1": 2.5, "D1": "hi", "E1": ""})
        self.assertIsInstance(r["A1"], int)

    def test_arith(self):
        r = evaluate({"A1": "=1+2*3", "A2": "=-(1+2)*3", "A3": "= 2 * ( a1 - 1 )",
                      "A4": "=B9+1", "A5": "=7/2"})
        self.assertEqual([r[k] for k in ("A1", "A2", "A3", "A4", "A5")],
                         [7, -9, 12, 1, 3.5])

    def test_funcs(self):
        c = {"A1": "1", "A2": "5", "A3": "x", "B1": "3", "B2": ""}
        c.update({"C1": "=sum(A1:B3)", "C2": "=Min(A1:B3, 0)", "C3": "=MAX(A1:A2,B1*10)",
                  "C4": "=AVG(A1:B3)", "C5": "=SUM(D1:D3)", "C6": "=MIN(A3:A3)",
                  "C7": "=AVG(D1:D2)", "C8": "=MAX(D1:D2)"})
        r = evaluate(c)
        self.assertEqual([r["C%d" % i] for i in range(1, 9)],
                         [9, 0, 30, 3, 0, "#VALUE!", "#VALUE!", "#VALUE!"])

    def test_errors(self):
        r = evaluate({"A1": "=1/0", "A2": "=A1+1", "A3": "=SUM(A1:A2)", "A4": "x",
                      "A5": "=A4+1", "A6": "=1+", "A7": "=A6*2", "A8": "=FOO(1)",
                      "A9": "=SUM()", "B1": "=A4", "B2": "=(1", "B3": "=1/(2-2)+A4"})
        self.assertEqual([r[k] for k in ("A1", "A2", "A3", "A5", "A6", "A7", "A8", "A9", "B1", "B2", "B3")],
                         ["#DIV/0!", "#DIV/0!", "#DIV/0!", "#VALUE!", "#SYNTAX!",
                          "#SYNTAX!", "#SYNTAX!", "#SYNTAX!", "#VALUE!", "#SYNTAX!", "#DIV/0!"])

    def test_cycle(self):
        r = evaluate({"A1": "=B1", "B1": "=A1", "C1": "=A1+1", "D1": "=C1", "E1": "=E1",
                      "F1": "=1/0+A1", "G1": "=SUM(A1:B1)", "H1": "4"})
        for k in ("A1", "B1", "C1", "D1", "E1", "G1"):
            self.assertEqual(r[k], "#CYCLE!")
        self.assertEqual(r["F1"], "#DIV/0!")
        self.assertEqual(r["H1"], 4)

    def test_chain(self):
        c = {"A1": "1"}
        for i in range(2, 5001):
            c["A%d" % i] = "=A%d+1" % (i - 1)
        self.assertEqual(evaluate(c)["A5000"], 5000)


if __name__ == "__main__":
    unittest.main()
