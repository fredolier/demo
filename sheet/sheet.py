"""A small spreadsheet engine.

`evaluate(cells)` takes a dict from cell name to what was typed and
returns a dict with the same keys and the computed values.

Python standard library only; no `eval` and no `exec`.
"""

import re
from collections import deque

ERRORS = ("#DIV/0!", "#CYCLE!", "#VALUE!", "#SYNTAX!")
FUNCTIONS = ("SUM", "MIN", "MAX", "AVG")


class FormulaError(Exception):
    """Raised when a formula cannot be read."""


_TOKEN_RE = re.compile(
    r"(?P<num>\d+(?:\.\d*)?|\.\d+)"
    r"|(?P<id>[A-Za-z]+[0-9]*)"
    r"|(?P<sym>[+\-*/(),:])"
    r"|(?P<space>\s+)"
)
_CELL_RE = re.compile(r"[A-Za-z]+\d+")
_NUMBER_RE = re.compile(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)")


def _tokenize(text):
    """Split a formula body into (kind, value) tokens; spaces are skipped."""
    tokens = []
    pos = 0
    while pos < len(text):
        match = _TOKEN_RE.match(text, pos)
        if match is None:
            raise FormulaError("unexpected character %r" % text[pos])
        pos = match.end()
        kind = match.lastgroup
        if kind == "space":
            continue
        if kind == "num":
            text_value = match.group()
            if "." in text_value:
                tokens.append(("num", float(text_value)))
            else:
                tokens.append(("num", int(text_value)))
        else:
            tokens.append((kind, match.group()))
    return tokens


class _Parser:
    """Recursive-descent parser producing a small tuple-based tree.

    Nodes: ("num", value), ("ref", NAME), ("neg", node),
    ("bin", op, left, right), ("func", NAME, [args]) where each function
    argument is ("range", FIRST, LAST) or an expression node.
    """

    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0

    def peek(self):
        if self.pos < len(self.tokens):
            return self.tokens[self.pos]
        return None

    def take(self):
        token = self.peek()
        if token is None:
            raise FormulaError("unexpected end of formula")
        self.pos += 1
        return token

    def match_sym(self, symbol):
        token = self.peek()
        if token is not None and token[0] == "sym" and token[1] == symbol:
            self.pos += 1
            return True
        return False

    def expect_sym(self, symbol):
        if not self.match_sym(symbol):
            raise FormulaError("expected %r" % symbol)

    def parse(self):
        node = self.expression()
        if self.pos != len(self.tokens):
            raise FormulaError("unexpected trailing input")
        return node

    def expression(self):
        node = self.term()
        while True:
            if self.match_sym("+"):
                node = ("bin", "+", node, self.term())
            elif self.match_sym("-"):
                node = ("bin", "-", node, self.term())
            else:
                return node

    def term(self):
        node = self.factor()
        while True:
            if self.match_sym("*"):
                node = ("bin", "*", node, self.factor())
            elif self.match_sym("/"):
                node = ("bin", "/", node, self.factor())
            else:
                return node

    def factor(self):
        if self.match_sym("-"):
            return ("neg", self.factor())
        return self.atom()

    def atom(self):
        kind, value = self.take()
        if kind == "num":
            return ("num", value)
        if kind == "id":
            after = self.peek()
            if after is not None and after[0] == "sym" and after[1] == "(":
                return self.call(value)
            if _CELL_RE.fullmatch(value):
                return ("ref", value.upper())
            raise FormulaError("bad cell reference %r" % value)
        if kind == "sym" and value == "(":
            node = self.expression()
            self.expect_sym(")")
            return node
        raise FormulaError("unexpected token %r" % (value,))

    def call(self, name):
        name = name.upper()
        if name not in FUNCTIONS:
            raise FormulaError("unknown function %r" % name)
        self.pos += 1  # the '(' already peeked in atom()
        args = [self.argument()]
        while self.match_sym(","):
            args.append(self.argument())
        self.expect_sym(")")
        return ("func", name, args)

    def argument(self):
        # A range "A1:B3", otherwise a plain expression.
        token = self.peek()
        if token is not None and token[0] == "id" and _CELL_RE.fullmatch(token[1]):
            after = self.tokens[self.pos + 1] if self.pos + 1 < len(self.tokens) else None
            third = self.tokens[self.pos + 2] if self.pos + 2 < len(self.tokens) else None
            if (
                after is not None and after == ("sym", ":")
                and third is not None and third[0] == "id"
                and _CELL_RE.fullmatch(third[1])
            ):
                first = self.take()[1].upper()
                self.take()  # ':'
                second = self.take()[1].upper()
                return ("range", first, second)
        return self.expression()


def _cell_parts(name):
    """Return (column, row) for a validated cell name such as 'AB12'."""
    match = re.match(r"([A-Za-z]+)(\d+)", name)
    column = 0
    for letter in match.group(1).upper():
        column = column * 26 + (ord(letter) - 64)
    return column, int(match.group(2))


def _range_cells(first, second, present):
    """Names of the cells of a range that exist, in reading order."""
    col1, row1 = _cell_parts(first)
    col2, row2 = _cell_parts(second)
    if col1 > col2:
        col1, col2 = col2, col1
    if row1 > row2:
        row1, row2 = row2, row1
    found = []
    for name in present:
        col, row = _cell_parts(name)
        if col1 <= col <= col2 and row1 <= row <= row2:
            found.append((row, col, name))
    found.sort()
    return [name for _, _, name in found]


def _collect_refs(node, present, refs):
    """Add every cell name an expression tree may read."""
    kind = node[0]
    if kind == "ref":
        refs.add(node[1])
    elif kind == "neg":
        _collect_refs(node[1], present, refs)
    elif kind == "bin":
        _collect_refs(node[2], present, refs)
        _collect_refs(node[3], present, refs)
    elif kind == "func":
        for arg in node[2]:
            if arg[0] == "range":
                refs.update(_range_cells(arg[1], arg[2], present))
            else:
                _collect_refs(arg, present, refs)


def _constant(raw):
    """The value of a cell that is not a formula."""
    if isinstance(raw, (int, float)):
        return raw
    text = "" if raw is None else str(raw)
    if _NUMBER_RE.fullmatch(text):
        if "." in text:
            return float(text)
        return int(text)
    return text


def _is_error(value):
    return isinstance(value, str) and value in ERRORS


def _eval_node(node, results, present):
    """Evaluate an expression tree against already-computed cell values."""
    kind = node[0]
    if kind == "num":
        return node[1]
    if kind == "ref":
        value = results.get(node[1], 0)
        if value == "":
            return 0  # a missing or empty cell counts as 0 in arithmetic
        return value
    if kind == "neg":
        value = _eval_node(node[1], results, present)
        if _is_error(value):
            return value
        if isinstance(value, (int, float)):
            return -value
        return "#VALUE!"
    if kind == "bin":
        op = node[1]
        left = _eval_node(node[2], results, present)
        if _is_error(left):
            return left
        if not isinstance(left, (int, float)):
            return "#VALUE!"  # text met first, from left to right
        right = _eval_node(node[3], results, present)
        if _is_error(right):
            return right
        if not isinstance(right, (int, float)):
            return "#VALUE!"
        if op == "+":
            return left + right
        if op == "-":
            return left - right
        if op == "*":
            return left * right
        if right == 0:
            return "#DIV/0!"
        return left / right
    # A function call.
    name, args = node[1], node[2]
    values = []
    for arg in args:
        if arg[0] == "range":
            for cell in _range_cells(arg[1], arg[2], present):
                value = results[cell]
                if _is_error(value):
                    return value
                if isinstance(value, (int, float)):
                    values.append(value)  # text, empty cells are ignored
        else:
            value = _eval_node(arg, results, present)
            if _is_error(value):
                return value
            if not isinstance(value, (int, float)):
                return "#VALUE!"
            values.append(value)
    if name == "SUM":
        return sum(values)
    if not values:
        return "#VALUE!"
    if name == "MIN":
        return min(values)
    if name == "MAX":
        return max(values)
    return sum(values) / len(values)  # AVG


def _cycle_nodes(graph):
    """Names of the formula cells that belong to a cycle (Tarjan, iterative)."""
    index = {}
    low = {}
    on_stack = set()
    stack = []
    cycles = set()
    counter = 0
    for root in graph:
        if root in index:
            continue
        index[root] = low[root] = counter
        counter += 1
        stack.append(root)
        on_stack.add(root)
        work = [(root, iter(graph[root]))]
        while work:
            node, deps = work[-1]
            advanced = False
            for dep in deps:
                if dep not in index:
                    index[dep] = low[dep] = counter
                    counter += 1
                    stack.append(dep)
                    on_stack.add(dep)
                    work.append((dep, iter(graph[dep])))
                    advanced = True
                    break
                if dep in on_stack and index[dep] < low[node]:
                    low[node] = index[dep]
            if advanced:
                continue
            work.pop()
            if work:
                parent = work[-1][0]
                if low[node] < low[parent]:
                    low[parent] = low[node]
            if low[node] == index[node]:
                component = []
                while True:
                    member = stack.pop()
                    on_stack.discard(member)
                    component.append(member)
                    if member == node:
                        break
                if len(component) > 1 or node in graph[node]:
                    cycles.update(component)
    return cycles


def evaluate(cells):
    """Compute every cell of a spreadsheet given as a dict of typed strings."""
    present = {}
    for key in cells:
        present[str(key).upper()] = key
    valid_names = {name for name in present if _CELL_RE.fullmatch(name)}

    results = {}
    formulas = {}
    for key, raw in cells.items():
        name = str(key).upper()
        if isinstance(raw, str) and raw.startswith("="):
            try:
                formulas[name] = _Parser(_tokenize(raw[1:])).parse()
            except FormulaError:
                results[name] = "#SYNTAX!"
            continue
        results[name] = _constant(raw)

    # Dependencies between formula cells only; constants never cycle.
    graph = {}
    for name, tree in formulas.items():
        refs = set()
        _collect_refs(tree, valid_names, refs)
        graph[name] = {ref for ref in refs if ref in formulas}

    # Cells in a cycle, and every cell that depends on one of them.
    marked = _cycle_nodes(graph)
    rdeps = {}
    for name, deps in graph.items():
        for dep in deps:
            rdeps.setdefault(dep, []).append(name)
    queue = deque(marked)
    while queue:
        node = queue.popleft()
        for parent in rdeps.get(node, ()):
            if parent not in marked:
                marked.add(parent)
                queue.append(parent)
    for name in marked:
        results[name] = "#CYCLE!"

    # Topological order for the remaining formulas, then plain evaluation.
    remaining = [name for name in graph if name not in marked]
    indegree = {name: 0 for name in remaining}
    dependents = {name: [] for name in remaining}
    for name in remaining:
        for dep in graph[name]:
            if dep in indegree:
                indegree[name] += 1
                dependents[dep].append(name)
    ready = deque(name for name in remaining if indegree[name] == 0)
    while ready:
        name = ready.popleft()
        results[name] = _eval_node(formulas[name], results, valid_names)
        for child in dependents[name]:
            indegree[child] -= 1
            if indegree[child] == 0:
                ready.append(child)
    # Safety net: only reachable if a cycle escaped detection above.
    for name in remaining:
        if name not in results:
            results[name] = "#CYCLE!"

    return {key: results[str(key).upper()] for key in cells}
