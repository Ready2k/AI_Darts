"""Decide which browser pages and machines may talk to the backend.

Binding to 127.0.0.1 keeps other *machines* out, but not other *web pages*: any
site open in a browser on this machine can send requests to localhost:8000. So
every request is checked, whatever address the server is bound to:

  • Host must be a name we expect (blocks DNS rebinding, where a hostile domain
    is re-pointed at 127.0.0.1 to read our responses as "same origin").
  • Origin, when the browser sends one, must be a trusted page. This also covers
    WebSockets, which CORS does not.
  • A cross-site request without an Origin (an <img> pointed at a camera stream,
    say) must carry a trusted Referer.

Trusted pages are those served from this machine, on any port.

Requests with no Origin and no cross-site marker (curl, scripts) are allowed:
this is a browser defence, not a login.
"""

import ipaddress
from urllib.parse import urlsplit

# Also used as the CORS allow_origin_regex, so the two checks agree.
LOOPBACK_ORIGIN_REGEX = r"https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?"
_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def _is_loopback_url(url):
    """True if `url` (an origin or full URL) is http(s) on a loopback name."""
    try:
        parts = urlsplit(url)
        return parts.scheme in ("http", "https") and parts.hostname in _LOOPBACK_HOSTS
    except ValueError:
        return False


def is_loopback_client(scope):
    """True if the TCP peer is this machine. A reverse proxy running here makes
    every visitor look local, so a proxy must block /api/shutdown itself."""
    client = scope.get("client")
    if not client:
        return False
    try:
        ip = ipaddress.ip_address(client[0])
    except ValueError:
        return False
    return (getattr(ip, "ipv4_mapped", None) or ip).is_loopback


class RequestGuard:
    """Raw ASGI middleware (so long-lived MJPEG responses aren't re-wrapped)."""

    def __init__(self, app):
        self.app = app

    @staticmethod
    def refusal(scope):
        """Why this request must be refused, or None to let it through."""
        headers = {k.decode("latin-1").lower(): v.decode("latin-1")
                   for k, v in scope.get("headers") or []}
        if not _is_loopback_url("http://" + headers.get("host", "")):
            return "host not allowed"
        origin = headers.get("origin")
        if origin is not None:
            return None if _is_loopback_url(origin) else "origin not allowed"
        if (headers.get("sec-fetch-site") == "cross-site"
                and not _is_loopback_url(headers.get("referer", ""))):
            return "cross-site request not allowed"
        return None

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        reason = self.refusal(scope)
        if reason is None:
            await self.app(scope, receive, send)
        elif scope["type"] == "websocket":
            await receive()   # the "websocket.connect" event
            await send({"type": "websocket.close", "code": 1008, "reason": reason})
        else:
            await send({"type": "http.response.start", "status": 403,
                        "headers": [(b"content-type", b"text/plain")]})
            await send({"type": "http.response.body", "body": reason.encode()})
