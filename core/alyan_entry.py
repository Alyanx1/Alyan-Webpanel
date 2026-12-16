#!/usr/bin/env python3
"""
Unified multi-entrypoint dispatcher for Nuitka compiled runtime.
Uses lazy imports per entrypoint so fast CLI invocations (`alyan-ctl`) never
load FastAPI/Pydantic/Uvicorn/Httpx and execute in milliseconds with minimal CPU.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path


def dispatch() -> None:
    invoked = Path(sys.argv[0]).name.lower()
    if invoked.endswith(".bin"):
        invoked = invoked[:-4]

    mode = os.environ.get("ALYAN_ENTRYPOINT", "").strip().lower() or invoked
    if mode in ("alyan-ctl", "ctl"):
        import alyan_ctl
        alyan_ctl.main()
    elif mode in ("alyan-panel", "panel"):
        import alyan_panel
        alyan_panel.run_server()
    elif mode in ("alyan-guard", "guard"):
        import alyan_guard
        alyan_guard.main()
    elif mode in ("alyan-wsd", "wsd"):
        import asyncio
        import alyan_wsd
        try:
            asyncio.run(alyan_wsd.main())
        except KeyboardInterrupt:
            pass
    elif mode in ("alyan-bot", "bot"):
        import asyncio
        import alyan_bot
        asyncio.run(alyan_bot.main())
    else:
        sys.stderr.write(f"Unknown Alyan runtime entrypoint: {mode}\n")
        sys.exit(2)


if __name__ == "__main__":
    dispatch()
