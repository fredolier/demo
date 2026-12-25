"""A small, dependency-aware spreadsheet evaluator."""

from collections import deque
import re


_DIV_ZERO = "#DIV/0!"
_CYCLE = "#CYCLE!"
_VALUE = "#VALUE!"
_SYNTAX = "#SYNTAX!"

_NUMBER_PREFIX = re.compile(
    r"(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?"
)
_NUMBER_LITERAL = re.compile(
    r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?"
)
_WORD = re.compile(r"[A-Za-z][A-Za-z0-9]*")
_REFERENCE = re.compile(r"([A-Za-z]+)([0-9]+)")
_FUNCTIONS = {"SUM", "MIN", "MAX", "AVG"}
_MISSING = ("missing", None)


class _FormulaSyntax(Exception):
    pass


def _number(value):
    return ("number", value)


def _error(message):
    return ("error", message)


def _normalize_name(name):
    return str(name).upper()


def _reference(token):
    """Return a normalized reference, or None for another kind of word."""
    if token[0] != "word":
        return None
    match = _REFERENCE.fullmatch(token[1])
    if match is None or int(match.group(2)) == 0:
        return None
    return match.group(1).upper() + match.group(2)


def _tokenize(source):
    tokens = []
    position = 0
    while position < len(source):
        char = source[position]
        if char.isspace():
            position += 1
            continue

        match = _NUMBER_PREFIX.match(source, position)
        if match is not None:
            text = match.group(0)
            try:
                value = (
                    float(text)
                    if any(marker in text for marker in ".eE")
                    else int(text)
                )
            except (ValueError, OverflowError) as exc:
                raise _FormulaSyntax from exc
            tokens.append(("number", value))
            position = match.end()
            continue

        match = _WORD.match(source, position)
        if match is not None:
            tokens.append(("word", match.group(0)))
            position = match.end()
            continue

        if char in "+-*/(),:":
            tokens.append((char, char))
            position += 1
            continue

        raise _FormulaSyntax

    tokens.append(("eof", None))
    return tokens


class _Parser:
    def __init__(self, source):
        self.tokens = _tokenize(source)
        self.position = 0

    def peek(self, offset=0):
        return self.tokens[self.position + offset]

    def take(self):
        token = self.peek()
        self.position += 1
        return token

    def accept(self, kind):
        if self.peek()[0] == kind:
            return self.take()
        return None

    def expect(self, kind):
        token = self.accept(kind)
        if token is None:
            raise _FormulaSyntax
        return token

    def parse(self):
        if self.peek()[0] == "eof":
            raise _FormulaSyntax
        tree = self.expression()
        self.expect("eof")
        return tree

    def expression(self):
        tree = self.term()
        while self.peek()[0] in ("+", "-"):
            operator = self.take()[0]
            tree = ("binary", operator, tree, self.term())
        return tree

    def term(self):
        tree = self.unary()
        while self.peek()[0] in ("*", "/"):
            operator = self.take()[0]
            tree = ("binary", operator, tree, self.unary())
        return tree

    def unary(self):
        if self.accept("-") is not None:
            return ("unary", self.unary())
        return self.primary()

    def primary(self):
        token = self.peek()
        if token[0] == "number":
            self.take()
            return ("number", token[1])

        if self.accept("(") is not None:
            tree = self.expression()
            self.expect(")")
            return tree

        reference = _reference(token)
        if reference is not None:
            self.take()
            return ("reference", reference)

        if token[0] == "word" and token[1].upper() in _FUNCTIONS:
            name = self.take()[1].upper()
            self.expect("(")
            arguments = [self.argument()]
            while self.accept(",") is not None:
                arguments.append(self.argument())
            self.expect(")")
            return ("function", name, arguments)

        raise _FormulaSyntax

    def argument(self):
        start = _reference(self.peek())
        if start is not None and self.peek(1)[0] == ":":
            self.take()
            self.take()
            end = _reference(self.peek())
            if end is None:
                raise _FormulaSyntax
            self.take()
            return ("range", start, end)
        return self.expression()


def _column_number(name):
    match = _REFERENCE.fullmatch(name)
    number = 0
    for char in match.group(1):
        number = number * 26 + ord(char) - ord("A") + 1
    return number, int(match.group(2))


def _column_name(number):
    chars = []
    while number:
        number, remainder = divmod(number - 1, 26)
        chars.append(chr(ord("A") + remainder))
    return "".join(reversed(chars))


def _range_references(start, end):
    start_column, start_row = _column_number(start)
    end_column, end_row = _column_number(end)
    first_column = min(start_column, end_column)
    last_column = max(start_column, end_column)
    first_row = min(start_row, end_row)
    last_row = max(start_row, end_row)

    for row in range(first_row, last_row + 1):
        for column in range(first_column, last_column + 1):
            yield _column_name(column) + str(row)


def _walk_references(tree):
    kind = tree[0]
    if kind == "reference":
        yield tree[1]
    elif kind == "range":
        yield from _range_references(tree[1], tree[2])
    elif kind == "unary":
        yield from _walk_references(tree[1])
    elif kind == "binary":
        yield from _walk_references(tree[2])
        yield from _walk_references(tree[3])
    elif kind == "function":
        for argument in tree[2]:
            yield from _walk_references(argument)


def _literal(value):
    if isinstance(value, str):
        if value == "":
            return ("empty", "")
        if _NUMBER_LITERAL.fullmatch(value):
            try:
                number = (
                    float(value)
                    if any(marker in value for marker in ".eE")
                    else int(value)
                )
            except (ValueError, OverflowError):
                return ("text", value)
            return _number(number)
        return ("text", value)
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return _number(value)
    return ("text", value)


def _as_number(value):
    kind, contents = value
    if kind == "number" or kind == "error":
        return value
    if kind in ("missing", "empty"):
        return _number(0)
    return _error(_VALUE)


class _Evaluator:
    def __init__(self, values):
        self.values = values

    def cell(self, name):
        return self.values.get(name, _MISSING)

    def evaluate(self, tree):
        kind = tree[0]
        if kind == "number":
            return _number(tree[1])
        if kind == "reference":
            return self.cell(tree[1])
        if kind == "unary":
            value = _as_number(self.evaluate(tree[1]))
            if value[0] == "error":
                return value
            return _number(-value[1])
        if kind == "binary":
            return self.binary(tree)
        if kind == "function":
            return self.function(tree)
        raise _FormulaSyntax

    def binary(self, tree):
        _, operator, left_tree, right_tree = tree
        left = _as_number(self.evaluate(left_tree))
        if left[0] == "error":
            return left
        right = _as_number(self.evaluate(right_tree))
        if right[0] == "error":
            return right

        if operator == "+":
            return _number(left[1] + right[1])
        if operator == "-":
            return _number(left[1] - right[1])
        if operator == "*":
            return _number(left[1] * right[1])
        if right[1] == 0:
            return _error(_DIV_ZERO)
        return _number(left[1] / right[1])

    def function(self, tree):
        _, name, arguments = tree
        numbers = []
        for argument in arguments:
            if argument[0] == "range":
                for reference in _range_references(argument[1], argument[2]):
                    value = self.cell(reference)
                    if value[0] == "error":
                        return value
                    if value[0] == "number":
                        numbers.append(value[1])
            else:
                value = _as_number(self.evaluate(argument))
                if value[0] == "error":
                    return value
                numbers.append(value[1])

        if not numbers:
            return _number(0) if name == "SUM" else _error(_VALUE)
        if name == "SUM":
            return _number(sum(numbers))
        if name == "MIN":
            return _number(min(numbers))
        if name == "MAX":
            return _number(max(numbers))
        return _number(sum(numbers) / len(numbers))


def evaluate(cells):
    """Compute all cells and return a dict with the original keys.

    Formula dependencies are processed iteratively.  Consequently, long
    dependency chains do not consume Python call stack, and anything left
    after the topological pass is either in a cycle or depends on one.
    """
    raw_values = {_normalize_name(name): value for name, value in cells.items()}
    formula_order = []
    formula_set = set()
    trees = {}
    values = {}

    for name, raw in raw_values.items():
        if isinstance(raw, str) and raw.startswith("="):
            formula_order.append(name)
            formula_set.add(name)
            try:
                trees[name] = _Parser(raw[1:]).parse()
            except _FormulaSyntax:
                values[name] = _error(_SYNTAX)
        else:
            values[name] = _literal(raw)

    pending = {name: 0 for name in formula_order}
    dependents = {name: [] for name in formula_order}
    for name, tree in trees.items():
        dependencies = {
            reference
            for reference in _walk_references(tree)
            if reference in formula_set
        }
        pending[name] = len(dependencies)
        for dependency in dependencies:
            dependents[dependency].append(name)

    ready = deque(name for name in formula_order if pending[name] == 0)
    evaluator = _Evaluator(values)
    while ready:
        name = ready.popleft()
        if name not in values:
            values[name] = evaluator.evaluate(trees[name])
        for dependent in dependents[name]:
            pending[dependent] -= 1
            if pending[dependent] == 0:
                ready.append(dependent)

    for name in formula_order:
        if name not in values:
            values[name] = _error(_CYCLE)

    results = {}
    for original_name in cells:
        name = _normalize_name(original_name)
        kind, value = values[name]
        if name in formula_set and kind in ("missing", "empty"):
            value = 0
        results[original_name] = value
    return results
