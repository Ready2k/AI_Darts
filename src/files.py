"""Write a file in one step, so nobody ever reads half of it."""

import os
import time


def replace_text(path, text):
    """Put `text` in `path` through a temporary file. Raises OSError if it can't.

    Windows refuses to replace a file while anything has it open: our own
    readers, a virus scanner, OneDrive. That lasts a moment, so try again."""
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    for wait in (0.02, 0.05, 0.1, 0.2, 0.3, None):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if wait is None:
                raise
            time.sleep(wait)
