"""sheet.py - a small spreadsheet engine.

Standard library only: the formula text is read by hand and walked, never
handed over to Python.

    evaluate(cells) -> dict

`cells` maps a cell name ("A1") to what was typed in it ("2", "hello",
"=A1*3").  The result has the same keys and the computed values: a number
(int or float), a text (as it was typed), or an error string among
"#DIV/0!", "#CYCLE!", "#VALUE!" and "#SYNTAX!".
"""

import re
from collections import deque

DIV0 = "#DIV/0!"
CYCLE = "#CYCLE!"
VALUE = "#VALUE!"
SYNTAX = "#SYNTAX!"

FUNCTIONS = ("SUM", "MIN", "MAX", "AVG")


class _Err(object):
    """An error value travelling inside the engine."""

    __slots__ = ("code",)

    def __init__(self, code):
        self.code = code

    def __repr__(self):
        return "sheet error %s" % self.code


_E_DIV0 = _Err(DIV0)
_E_CYCLE = _Err(CYCLE)
_E_VALUE = _Err(VALUE)
_E_SYNTAX = _Err(SYNTAX)

_NUMBER = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$")
_REF = re.compile(r"^([A-Za-z]+)([0-9]+)$")

_OPERATORS = "+-*/(),:"


class _BadFormula(Exception):
    """Raised while reading a formula that makes no sense."""


# ---------------------------------------------------------------- reading


def _tokenize(text):
    """Split a formula body into tokens: ("num", s), ("name", s), or an
    operator character.  Spaces are ignored."""
    tokens = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch.isspace():
            i += 1
            continue
        if ch in _OPERATORS:
            tokens.append(ch)
            i += 1
            continue
        if ch.isdigit() or (ch == "." and i + 1 < n and text[i + 1].isdigit()):
            j = i
            while j < n and (text[j].isdigit() or text[j] == "."):
                j += 1
            if j < n and text[j] in "eE":
                k = j + 1
                if k < n and text[k] in "+-":
                    k += 1
                if k < n and text[k].isdigit():
                    while k < n and text[k].isdigit():
                        k += 1
                    j = k
            tokens.append(("num", text[i:j]))
            i = j
            continue
        if ch.isalpha() or ch == "_":
            j = i
            while j < n and (text[j].isalnum() or text[j] == "_"):
                j += 1
            tokens.append(("name", text[i:j]))
            i = j
            continue
        raise _BadFormula(ch)
    return tokens


class _Parser(object):
    """Recursive descent reader for the formula grammar.

    expr   := term (("+" | "-") term)*
    term   := unary (("*" | "/") unary)*
    unary  := ("+" | "-")* primary
    prim   := number | "(" expr ")" | name "(" args ")" | cell-ref
    args   := arg ("," arg)*
    arg    := cell-ref ":" cell-ref | expr

    The + - and * / chains are kept flat, so a long formula does not make a
    deep tree.
    """

    def __init__(self, tokens):
        self.toks = tokens
        self.i = 0

    def peek(self):
        if self.i < len(self.toks):
            return self.toks[self.i]
        return None

    def at(self, k):
        if k < len(self.toks):
            return self.toks[k]
        return None

    def parse(self):
        node = self.expr()
        if self.i != len(self.toks):
            raise _BadFormula("trailing input")
        return node

    def expr(self):
        parts = [(1, self.term())]
        while True:
            t = self.peek()
            if t == "+":
                self.i += 1
                parts.append((1, self.term()))
            elif t == "-":
                self.i += 1
                parts.append((-1, self.term()))
            else:
                break
        if len(parts) == 1:
            return parts[0][1]
        return ("add", parts)

    def term(self):
        parts = [("*", self.unary())]
        while True:
            t = self.peek()
            if t == "*":
                self.i += 1
                parts.append(("*", self.unary()))
            elif t == "/":
                self.i += 1
                parts.append(("/", self.unary()))
            else:
                break
        if len(parts) == 1:
            return parts[0][1]
        return ("mul", parts)

    def unary(self):
        negate = False
        while True:
            t = self.peek()
            if t == "-":
                negate = not negate
                self.i += 1
            elif t == "+":
                self.i += 1
            else:
                break
        node = self.primary()
        if negate:
            return ("neg", node)
        return node

    def primary(self):
        t = self.peek()
        if t is None:
            raise _BadFormula("unexpected end")
        if isinstance(t, tuple):
            kind, text = t
            if kind == "num":
                self.i += 1
                if "." in text or "e" in text or "E" in text:
                    return ("num", float(text))
                return ("num", int(text))
            # a name: a function call or a cell reference
            self.i += 1
            if self.peek() == "(":
                name = text.upper()
                if name not in FUNCTIONS:
                    raise _BadFormula("unknown function %s" % text)
                self.i += 1
                return ("func", name, self.arguments())
            if _REF.match(text):
                return ("ref", text.upper())
            raise _BadFormula("bad name %s" % text)
        if t == "(":
            self.i += 1
            node = self.expr()
            if self.peek() != ")":
                raise _BadFormula("missing )")
            self.i += 1
            return node
        raise _BadFormula("unexpected %r" % (t,))

    def arguments(self):
        """Read the arguments of a function; the "(" is already eaten."""
        args = []
        if self.peek() == ")":
            raise _BadFormula("a function needs an argument")
        while True:
            args.append(self.argument())
            t = self.peek()
            if t == ",":
                self.i += 1
                continue
            if t == ")":
                self.i += 1
                return args
            raise _BadFormula("bad argument list")

    def argument(self):
        """A range (A1:B3) or an expression."""
        a, colon, b = self.peek(), self.at(self.i + 1), self.at(self.i + 2)
        if isinstance(a, tuple) and a[0] == "name" and colon == ":":
            if not (isinstance(b, tuple) and b[0] == "name"):
                raise _BadFormula("bad range")
            if not (_REF.match(a[1]) and _REF.match(b[1])):
                raise _BadFormula("bad range")
            self.i += 3
            return ("range", a[1].upper(), b[1].upper())
        return ("expr", self.expr())


def _parse_formula(body):
    return _Parser(_tokenize(body)).parse()


# ------------------------------------------------------------- cell names


def _split_ref(ref):
    m = _REF.match(ref)
    col = 0
    for ch in m.group(1).upper():
        col = col * 26 + (ord(ch) - 64)
    return col, int(m.group(2))


def _ref_name(col, row):
    letters = ""
    while col > 0:
        col, rem = divmod(col - 1, 26)
        letters = chr(65 + rem) + letters
    return letters + str(row)


def _range_names(first, last):
    """Cells of a range, row by row then column by column (A1, B1, A2...)."""
    c1, r1 = _split_ref(first)
    c2, r2 = _split_ref(last)
    if c1 > c2:
        c1, c2 = c2, c1
    if r1 > r2:
        r1, r2 = r2, r1
    for row in range(r1, r2 + 1):
        for col in range(c1, c2 + 1):
            yield _ref_name(col, row)


# --------------------------------------------------------- what a cell is


def _classify(raw):
    """Turn what was typed in a cell into ("lit", value), ("formula", tree)
    or ("err", error)."""
    if isinstance(raw, _Err):
        return ("err", raw)
    if raw is None:
        return ("lit", "")
    if isinstance(raw, bool):
        return ("lit", raw)
    if isinstance(raw, (int, float)):
        return ("lit", raw)
    text = raw if isinstance(raw, str) else str(raw)
    stripped = text.strip()
    if stripped.startswith("="):
        try:
            return ("formula", _parse_formula(stripped[1:]))
        except (_BadFormula, ValueError, RecursionError):
            return ("err", _E_SYNTAX)
    if _NUMBER.match(stripped):
        if "." in stripped or "e" in stripped or "E" in stripped:
            return ("lit", float(stripped))
        return ("lit", int(stripped))
    return ("lit", text)


def _collect_refs(node, into):
    """Every cell name a formula tree reads."""
    kind = node[0]
    if kind == "ref":
        into.add(node[1])
    elif kind == "neg":
        _collect_refs(node[1], into)
    elif kind == "add" or kind == "mul":
        for _, child in node[1]:
            _collect_refs(child, into)
    elif kind == "func":
        for arg in node[2]:
            if arg[0] == "range":
                for name in _range_names(arg[1], arg[2]):
                    into.add(name)
            else:
                _collect_refs(arg[1], into)


# --------------------------------------------------------------- computing


def _to_number(value):
    """A value used in arithmetic: numbers stay, an empty cell is 0,
    any other text is #VALUE!, an error stays."""
    if isinstance(value, _Err):
        return value
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, str):
        if value == "":
            return 0
        return _E_VALUE
    return _E_VALUE


def _eval_func(name, args, values, canon):
    numbers = []
    for arg in args:
        if arg[0] == "range":
            for ref in _range_names(arg[1], arg[2]):
                key = canon.get(ref)
                if key is None or key not in values:
                    continue  # missing cell: ignored
                value = values[key]
                if isinstance(value, _Err):
                    return value
                if isinstance(value, bool):
                    numbers.append(int(value))
                elif isinstance(value, (int, float)):
                    numbers.append(value)
                # text and empty cells are ignored in a range
        else:
            value = _eval_node(arg[1], values, canon)
            number = _to_number(value)
            if isinstance(number, _Err):
                return number
            numbers.append(number)
    if name == "SUM":
        total = 0
        for number in numbers:
            total = total + number
        return total
    if not numbers:
        return _E_VALUE
    if name == "MIN":
        return min(numbers)
    if name == "MAX":
        return max(numbers)
    return sum(numbers) / float(len(numbers))  # AVG


def _eval_node(node, values, canon):
    kind = node[0]
    if kind == "num":
        return node[1]
    if kind == "ref":
        key = canon.get(node[1])
        if key is None:
            return 0  # a missing cell counts as 0 in arithmetic
        return values[key]
    if kind == "neg":
        number = _to_number(_eval_node(node[1], values, canon))
        if isinstance(number, _Err):
            return number
        return -number
    if kind == "add":
        parts = node[1]
        total = _to_number(_eval_node(parts[0][1], values, canon))
        if isinstance(total, _Err):
            return total
        for sign, child in parts[1:]:
            number = _to_number(_eval_node(child, values, canon))
            if isinstance(number, _Err):
                return number
            if sign > 0:
                total = total + number
            else:
                total = total - number
        return total
    if kind == "mul":
        parts = node[1]
        total = _to_number(_eval_node(parts[0][1], values, canon))
        if isinstance(total, _Err):
            return total
        for op, child in parts[1:]:
            number = _to_number(_eval_node(child, values, canon))
            if isinstance(number, _Err):
                return number
            if op == "*":
                total = total * number
            else:
                if number == 0:
                    return _E_DIV0
                total = total / number
        return total
    if kind == "func":
        return _eval_func(node[1], node[2], values, canon)
    raise _BadFormula("unknown node %r" % (kind,))


def evaluate(cells):
    """Compute every cell of `cells` (a dict name -> what was typed)."""
    keys = list(cells.keys())
    canon = {}
    for key in keys:
        upper = key.upper()
        if upper not in canon:
            canon[upper] = key

    kind = {}
    for key in keys:
        kind[key] = _classify(cells[key])

    # The graph of "this cell reads that cell", counting only the cells that
    # exist: a missing cell is just 0 and needs no computing.
    dependents = dict((key, []) for key in keys)
    indegree = dict((key, 0) for key in keys)
    for key in keys:
        if kind[key][0] != "formula":
            continue
        refs = set()
        _collect_refs(kind[key][1], refs)
        deps = set(canon[ref] for ref in refs if ref in canon)
        indegree[key] = len(deps)
        for dep in deps:
            dependents[dep].append(key)

    # Cells with nothing left to wait for, then the ones they free.
    ready = deque(key for key in keys if indegree[key] == 0)
    values = {}
    while ready:
        key = ready.popleft()
        item = kind[key]
        if item[0] == "formula":
            values[key] = _eval_node(item[1], values, canon)
        else:
            values[key] = item[1]
        for dependent in dependents[key]:
            indegree[dependent] -= 1
            if indegree[dependent] == 0:
                ready.append(dependent)

    # Whatever never became ready is in a cycle, or reads one.
    result = {}
    for key in keys:
        value = values.get(key, _E_CYCLE)
        if isinstance(value, _Err):
            result[key] = value.code
        else:
            result[key] = value
    return result
