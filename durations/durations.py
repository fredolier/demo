"""Parse human-readable durations into whole minutes."""

import re
from decimal import Decimal


_MINUTES_RE = re.compile(r"([0-9]+)(?:\s*min)?", re.IGNORECASE)
_HOURS_RE = re.compile(
    r"([0-9]+)\s*h(?:\s*([0-9]{1,2}))?", re.IGNORECASE
)
_DECIMAL_HOURS_RE = re.compile(
    r"([0-9]+)[.,]([0-9]+)\s*h", re.IGNORECASE
)
_COLON_RE = re.compile(r"([0-9]+):([0-9]{1,2})")


def minutes(text):
    """Return the duration in *text* as a whole number of minutes.

    Accepted forms are minutes (``90`` or ``90 min``), hours with optional
    minutes (``1h``, ``1h30``), colon-separated hours and minutes (``2:15``),
    and decimal hours (``1.5h`` or ``1,5 h``). Units are case-insensitive.
    """
    if not isinstance(text, str):
        raise ValueError("duration must be text")

    value = text.strip()
    if not value:
        raise ValueError("empty duration")

    match = _MINUTES_RE.fullmatch(value)
    if match:
        return int(match.group(1))

    match = _HOURS_RE.fullmatch(value)
    if match:
        extra_minutes = int(match.group(2) or 0)
        if extra_minutes >= 60:
            raise ValueError("minutes must be between 0 and 59")
        return int(match.group(1)) * 60 + extra_minutes

    match = _COLON_RE.fullmatch(value)
    if match:
        extra_minutes = int(match.group(2))
        if extra_minutes >= 60:
            raise ValueError("minutes must be between 0 and 59")
        return int(match.group(1)) * 60 + extra_minutes

    match = _DECIMAL_HOURS_RE.fullmatch(value)
    if match:
        hours = Decimal(f"{match.group(1)}.{match.group(2)}")
        total = hours * 60
        if total != total.to_integral_value():
            raise ValueError("duration is not a whole number of minutes")
        return int(total)

    raise ValueError(f"invalid duration: {text!r}")
