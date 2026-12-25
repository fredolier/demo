"""Turn a duration typed by a person into a whole number of minutes."""


import re


# "2:15" -> 2 hours 15 minutes. Spaces around the colon are not part of
# what people type, but they do no harm.
_CLOCK_RE = re.compile(r"(\d+):(\d{1,2})")

# "1h", "1h30", "1 h 05", "1.5h", "1,5 h" -> hours, optional extra minutes.
_HOURS_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*H\s*(\d{1,2})?")

# "90 min" -> minutes.
_MIN_RE = re.compile(r"(\d+)\s*MIN")

# "90" -> minutes.
_BARE_RE = re.compile(r"\d+")


def minutes(text):
    """Return the duration in ``text`` as a whole number of minutes.

    Accepts plain minutes ("90"), "90 min", hours with optional extra
    minutes ("1h", "1h30", "1 h 05", "1.5h", "1,5 h") and the clock
    form "2:15". Case and surrounding spaces do not matter.

    Raises ValueError for anything else, including an empty string.
    """
    if not isinstance(text, str):
        raise ValueError("a duration must be given as text")

    s = text.strip().upper()
    if not s:
        raise ValueError("empty duration")

    m = _CLOCK_RE.fullmatch(s)
    if m:
        hours, extra = int(m.group(1)), int(m.group(2))
        if extra >= 60:
            raise ValueError("minutes out of range in %r" % text)
        return hours * 60 + extra

    m = _HOURS_RE.fullmatch(s)
    if m:
        hours_text, extra_text = m.group(1), m.group(2)
        if extra_text is not None:
            extra = int(extra_text)
            if extra >= 60:
                raise ValueError("minutes out of range in %r" % text)
            if "." in hours_text or "," in hours_text:
                raise ValueError("fractional hours with minutes in %r" % text)
            return int(hours_text) * 60 + extra
        hours = float(hours_text.replace(",", "."))
        total = hours * 60
        if not total.is_integer():
            raise ValueError("%r is not a whole number of minutes" % text)
        return int(total)

    m = _MIN_RE.fullmatch(s)
    if m:
        return int(m.group(1))

    if _BARE_RE.fullmatch(s):
        return int(s)

    raise ValueError("not a duration: %r" % text)
