"""Parse human-typed durations into whole minutes."""
import re

_MIN = re.compile(r"([0-9]+)(?: *(?:min|mins))?")
_HM = re.compile(r"([0-9]+) *h *(?:([0-9]{1,2})(?: *(?:min|mins|m))?)?")
_COLON = re.compile(r"([0-9]+) *: *([0-9]{2})")
_DEC = re.compile(r"([0-9]+)[.,]([0-9]+) *h")


def minutes(text):
    """Return the duration in whole minutes, or raise ValueError."""
    if not isinstance(text, str):
        raise ValueError(f"not a duration: {text!r}")
    s = text.strip().lower()
    m = _MIN.fullmatch(s)
    if m:
        return int(m.group(1))
    m = _DEC.fullmatch(s)
    if m:
        # exact rational arithmetic, rounding half up
        frac, digits = int(m.group(2)), len(m.group(2))
        num = (int(m.group(1)) * 10**digits + frac) * 60
        return (2 * num + 10**digits) // (2 * 10**digits)
    for rx in (_HM, _COLON):
        m = rx.fullmatch(s)
        if m:
            mm = int(m.group(2) or 0)
            if mm > 59:
                raise ValueError(f"minutes out of range: {text!r}")
            return int(m.group(1)) * 60 + mm
    raise ValueError(f"not a duration: {text!r}")
