#!/usr/bin/env python3
"""
Unified multi-entrypoint dispatcher for Nuitka compiled runtime.
Dispatches based on executable name (argv[0] basename) so all backend services
share one stripped native ELF runtime with instant startup and zero .py files on disk.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import banner_sync
import alyan_ctl
import alyan_guard
import alyan_wsd
import alyan_bot
import alyan_panel


def dispatch() -> None:
    invoked = Path(sys.argv[0]).name.lower()
    if invoked.endswith(".bin"):
        invoked = invoked[:-4]

    mode = os.environ.get("ALYAN_ENTRYPOINT", "").strip().lower() or invoked
    if mode in ("alyan-ctl", "ctl"):
        alyan_ctl.main()
    elif mode in ("alyan-panel", "panel"):
        alyan_panel.run_server()
    elif mode in ("alyan-guard", "guard"):
        alyan_guard.main()
    elif mode in ("alyan-wsd", "wsd"):
        try:
            asyncio.run(alyan_wsd.main())
        except KeyboardInterrupt:
            pass
    elif mode in ("alyan-bot", "bot"):
        asyncio.run(alyan_bot.main())
    else:
        sys.stderr.write(f"Unknown Alyan runtime entrypoint: {mode}\n")
        sys.exit(2)


if __name__ == "__main__":
    dispatch()
