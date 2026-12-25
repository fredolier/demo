"""A small spreadsheet engine (standard library only, no eval/exec)."""
import re
from collections import deque

_NUM = re.compile(r"[+-]?(\d+(\.\d*)?|\.\d+)")
_TOKEN = re.compile(r"(\d+\.?\d*|\.\d+)|([A-Za-z]+\d*)|([-+*/(),:])")
_REF = re.compile(r"([A-Z]+)(\d+)")
ERRORS = ("#DIV/0!", "#CYCLE!", "#VALUE!", "#SYNTAX!")
FUNCS = ("SUM", "MIN", "MAX", "AVG")


class _Syntax(Exception):
    pass


def _tokenize(s):
    s = re.sub(r"\s+", "", s)
    out, pos = [], 0
    while pos < len(s):
        m = _TOKEN.match(s, pos)
        if not m:
            raise _Syntax
        if m.group(1):
            t = m.group(1)
            out.append(("num", float(t) if "." in t else int(t)))
        elif m.group(2):
            out.append(("id", m.group(2).upper()))
        else:
            out.append(("op", m.group(3)))
        pos = m.end()
    return out


class _Parser:
    def __init__(self, toks):
        self.t, self.i = toks, 0

    def peek(self):
        return self.t[self.i] if self.i < len(self.t) else (None, None)

    def eat(self, op=None):
        tok = self.peek()
        if tok[0] is None or (op and tok != ("op", op)):
            raise _Syntax
        self.i += 1
        return tok

    def parse(self):
        n = self.expr()
        if self.i != len(self.t):
            raise _Syntax
        return n

    def expr(self):
        n = self.term()
        while self.peek() in (("op", "+"), ("op", "-")):
            op = self.eat()[1]
            n = ("bin", op, n, self.term())
        return n

    def term(self):
        n = self.unary()
        while self.peek() in (("op", "*"), ("op", "/")):
            op = self.eat()[1]
            n = ("bin", op, n, self.unary())
        return n

    def unary(self):
        if self.peek() == ("op", "-"):
            self.eat()
            return ("neg", self.unary())
        if self.peek() == ("op", "+"):
            self.eat()
            return self.unary()
        return self.atom()

    def atom(self):
        kind, val = self.peek()
        if kind == "num":
            self.eat()
            return ("num", val)
        if kind == "op" and val == "(":
            self.eat()
            n = self.expr()
            self.eat(")")
            return n
        if kind == "id":
            self.eat()
            if self.peek() == ("op", "("):
                if val not in FUNCS:
                    raise _Syntax
                self.eat()
                args = [self.arg()]
                while self.peek() == ("op", ","):
                    self.eat()
                    args.append(self.arg())
                self.eat(")")
                return ("call", val, args)
            if not _REF.fullmatch(val):
                raise _Syntax
            return ("ref", val)
        raise _Syntax

    def arg(self):
        k, v = self.peek()
        if (k == "id" and _REF.fullmatch(v) and self.i + 1 < len(self.t)
                and self.t[self.i + 1] == ("op", ":")):
            self.eat()
            self.eat(":")
            k2, v2 = self.eat()
            if k2 != "id" or not _REF.fullmatch(v2):
                raise _Syntax
            return ("range", v, v2)
        return self.expr()


def _col(letters):
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n


def _split(ref):
    m = _REF.fullmatch(ref)
    return _col(m.group(1)), int(m.group(2))


def _bounds(a, b):
    c1, r1 = _split(a)
    c2, r2 = _split(b)
    return min(c1, c2), max(c1, c2), min(r1, r2), max(r1, r2)


def _name(c, r):
    s = ""
    while c:
        c, rem = divmod(c - 1, 26)
        s = chr(65 + rem) + s
    return s + str(r)


def _range_names(a, b):
    c1, c2, r1, r2 = _bounds(a, b)
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            yield _name(c, r)


def _deps(ast, known):
    """Names of known cells the AST refers to."""
    out, stack = set(), [ast]
    while stack:
        n = stack.pop()
        k = n[0]
        if k == "ref":
            if n[1] in known:
                out.add(n[1])
        elif k == "range":
            c1, c2, r1, r2 = _bounds(n[1], n[2])
            if (c2 - c1 + 1) * (r2 - r1 + 1) <= len(known):
                out.update(x for x in _range_names(n[1], n[2]) if x in known)
            else:
                for name in known:
                    c, r = _split(name)
                    if c1 <= c <= c2 and r1 <= r <= r2:
                        out.add(name)
        elif k == "neg":
            stack.append(n[1])
        elif k == "bin":
            stack.extend((n[2], n[3]))
        elif k == "call":
            stack.extend(n[2])
    return out


def _is_err(v):
    return isinstance(v, str) and v in ERRORS


def _eval(n, vals):
    k = n[0]
    if k == "num":
        return n[1]
    if k == "ref":
        v = vals.get(n[1], "")
        if v == "":
            return 0
        return v if isinstance(v, (int, float)) or _is_err(v) else "#VALUE!"
    if k == "neg":
        v = _eval(n[1], vals)
        return v if _is_err(v) else -v
    if k == "bin":
        a = _eval(n[2], vals)
        if _is_err(a):
            return a
        b = _eval(n[3], vals)
        if _is_err(b):
            return b
        op = n[1]
        if op == "+":
            return a + b
        if op == "-":
            return a - b
        if op == "*":
            return a * b
        return "#DIV/0!" if b == 0 else a / b
    # call
    nums = []
    for arg in n[2]:
        if arg[0] == "range":
            for name in _range_names(arg[1], arg[2]):
                v = vals.get(name, "")
                if _is_err(v):
                    return v
                if isinstance(v, (int, float)):
                    nums.append(v)
        else:
            v = _eval(arg, vals)
            if _is_err(v):
                return v
            nums.append(v)
    f = n[1]
    if f == "SUM":
        return sum(nums)
    if not nums:
        return "#VALUE!"
    if f == "MIN":
        return min(nums)
    if f == "MAX":
        return max(nums)
    return sum(nums) / len(nums)


def _literal(text):
    if _NUM.fullmatch(text):
        return float(text) if ("." in text) else int(text)
    return text


def evaluate(cells):
    keys = {}
    for k in cells:
        keys[str(k).upper()] = k
    vals, asts = {}, {}
    for name, k in keys.items():
        raw = cells[k]
        raw = "" if raw is None else (raw if isinstance(raw, str) else str(raw))
        if raw.startswith("="):
            try:
                asts[name] = _Parser(_tokenize(raw[1:])).parse()
            except (_Syntax, RecursionError):
                vals[name] = "#SYNTAX!"
        else:
            vals[name] = _literal(raw)
    known = set(keys)
    deps = {n: _deps(a, known) for n, a in asts.items()}

    def kahn(pending):
        """Return (order, leftover) over formula cells in `pending`."""
        rev = {n: [] for n in pending}
        cnt = {}
        for n in pending:
            d = [x for x in deps[n] if x in pending]
            cnt[n] = len(d)
            for x in d:
                rev[x].append(n)
        q = deque(n for n in pending if cnt[n] == 0)
        order = []
        while q:
            n = q.popleft()
            order.append(n)
            for m in rev[n]:
                cnt[m] -= 1
                if cnt[m] == 0:
                    q.append(m)
        return order, {n for n in pending if cnt[n] > 0}, rev

    pending = set(asts)
    order, left, _ = kahn(pending)
    if left:
        # strip cells nothing in `left` depends on; what remains is the cycles
        cyc = set(left)
        users = {n: set() for n in cyc}
        for n in cyc:
            for x in deps[n]:
                if x in cyc:
                    users[x].add(n)
        q = deque(n for n in cyc if not users[n])
        while q:
            n = q.popleft()
            cyc.discard(n)
            for x in deps[n]:
                if x in cyc:
                    users[x].discard(n)
                    if not users[x]:
                        q.append(x)
        for n in cyc:
            vals[n] = "#CYCLE!"
        order, left, _ = kahn(pending - cyc)
    for n in order:
        try:
            vals[n] = _eval(asts[n], vals)
        except RecursionError:
            vals[n] = "#SYNTAX!"
    return {keys[n]: vals[n] for n in keys}
