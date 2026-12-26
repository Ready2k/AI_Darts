"""The arenas a match can be played in. This is only the list of ids: what each
one looks and sounds like is up to the broadcast view (frontend/src/config/venues.js
has their names, cinematic/rooms.js draws them)."""

VENUES = ("home", "club", "medium", "large")
DEFAULT = "large"


def valid(venue):
    """`venue` if it is one of ours, otherwise the default."""
    return venue if isinstance(venue, str) and venue in VENUES else DEFAULT
