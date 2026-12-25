"""Turn a duration typed by a person into a whole number of minutes.

Accepted forms (upper case and spaces around the parts included):

    90      90 min      1h      1h30      1 h 05      2:15      1.5h      1,5 h

Anything else raises ValueError.
"""

import re
from fractions import Fraction

_INTEGER_MINUTES = re.compile(r"([0-9]+)")
_INTEGER_MINUTES_WITH_UNIT = re.compile(r"([0-9]+)\s*min")
_HOURS_AND_MINUTES = re.compile(r"([0-9]+)\s*h(?:\s*([0-9]{1,2}))?")
_HOURS_AND_MINUTES_COLON = re.compile(r"([0-9]+)\s*:\s*([0-9]{1,2})")
_HOURS_DECIMAL = re.compile(r"([0-9]+)\s*[.,]\s*([0-9]+)\s*h")


def minutes(text):
    """Return the whole number of minutes the typed duration stands for.

    Raises ValueError when the text is not one of the accepted forms.
    """
    if not isinstance(text, str):
        raise ValueError(f"not a duration: {text!r}")
    value = " ".join(text.split()).lower()

    match = _INTEGER_MINUTES.fullmatch(value)
    if match:
        return int(match.group(1))

    match = _INTEGER_MINUTES_WITH_UNIT.fullmatch(value)
    if match:
        return int(match.group(1))

    match = _HOURS_AND_MINUTES.fullmatch(value)
    if match:
        return _hours_and_minutes(int(match.group(1)), _minutes_part(match.group(2)))

    match = _HOURS_AND_MINUTES_COLON.fullmatch(value)
    if match:
        return _hours_and_minutes(int(match.group(1)), _minutes_part(match.group(2)))

    match = _HOURS_DECIMAL.fullmatch(value)
    if match:
        whole, decimals = match.group(1), match.group(2)
        scale = 10 ** len(decimals)
        hours = Fraction(int(whole) * scale + int(decimals), scale)
        total = hours * 60
        if total.denominator != 1:
            raise ValueError(f"not a whole number of minutes: {text!r}")
        return int(total)

    raise ValueError(f"not a duration: {text!r}")


def _minutes_part(text):
    """Read the minutes after the hours; nothing means zero."""
    if not text:
        return 0
    return int(text)


def _hours_and_minutes(hours, mins):
    if mins >= 60:
        raise ValueError(f"{mins} is not a number of minutes")
    return hours * 60 + mins
