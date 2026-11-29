"""Keep long-running document streams alive without buffering their output."""

import asyncio
from contextlib import suppress


async def with_keepalive(events, interval=10):
    pending = None
    try:
        while True:
            if pending is None:
                pending = asyncio.create_task(anext(events))
            ready, _ = await asyncio.wait({pending}, timeout=interval)
            if not ready:
                # SSE comments do not change the client's last progress value.
                yield ": processing\n\n"
                continue
            try:
                event = pending.result()
            except StopAsyncIteration:
                return
            pending = None
            yield event
    finally:
        if pending is not None:
            pending.cancel()
            with suppress(asyncio.CancelledError, StopAsyncIteration):
                await pending
        await events.aclose()
