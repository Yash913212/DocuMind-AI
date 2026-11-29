"""Pin workspace routing for the entire request, including streamed responses."""
from starlette.responses import JSONResponse

from backend.config import get_privacy_mode, set_request_privacy_mode


class ModeIsolationMiddleware:
    def __init__(self, app):
        self.app = app
        self.active = 0
        self.switching = False

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        switching = scope["path"] == "/mode" and scope["method"] == "POST"
        if self.switching or (switching and self.active):
            response = JSONResponse(
                {"detail": "Wait for active uploads or responses to finish before changing workspace mode."},
                status_code=409,
            )
            return await response(scope, receive, send)
        # No await between checking and taking ownership in this event loop.
        if switching:
            self.switching = True
        else:
            self.active += 1
            set_request_privacy_mode(get_privacy_mode())
        try:
            async def send_private_response(message):
                if message["type"] == "http.response.start":
                    headers = [(key, value) for key, value in message.get("headers", [])
                               if key.lower() != b"cache-control"]
                    message = {**message, "headers": headers + [(b"cache-control", b"no-store")]}
                await send(message)
            await self.app(scope, receive, send_private_response)
        finally:
            if switching:
                self.switching = False
            else:
                self.active -= 1
                set_request_privacy_mode(None)
