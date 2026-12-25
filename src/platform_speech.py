"""Resolve a lightweight local speech command on macOS or Linux."""

import shutil


_EXECUTABLE = next(
    (path for name in ("say", "espeak-ng", "espeak")
     if (path := shutil.which(name)) is not None),
    None,
)


def command(text):
    """Return argv for speaking *text*, or None when no local engine exists."""
    return [_EXECUTABLE, str(text)] if _EXECUTABLE else None
