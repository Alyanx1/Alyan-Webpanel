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
    import license_guard
    if mode in ("alyan-ctl", "ctl"):
        is_live = any(x in sys.argv[1:6] for x in ("init", "license-check"))
        if not license_guard.enforce_license(
            allow_network=is_live or not os.path.exists(license_guard.LICENSE_FILE),
            force_refresh=is_live,
        ):
            sys.exit(2)
        if "license-check" in sys.argv[1:4]:
            return
        import alyan_ctl
        alyan_ctl.main()
    elif mode in ("alyan-panel", "panel"):
        if not license_guard.enforce_license(allow_network=True):
            sys.exit(2)
        import alyan_panel
        alyan_panel.run_server()
    elif mode in ("alyan-guard", "guard"):
        if not license_guard.enforce_license(allow_network=True):
            license_guard.lock_stack_services()
            sys.exit(2)
        import alyan_guard
        alyan_guard.main()
    elif mode in ("alyan-wsd", "wsd"):
        if not license_guard.enforce_license(allow_network=True):
            sys.exit(2)
        import asyncio
        import alyan_wsd
        try:
            asyncio.run(alyan_wsd.main())
        except KeyboardInterrupt:
            pass
    elif mode in ("alyan-bot", "bot"):
        if not license_guard.enforce_license(allow_network=True):
            sys.exit(2)
        import asyncio
        import alyan_bot
        asyncio.run(alyan_bot.main())
    elif mode in ("alyan-mtproto", "mtproto"):
        if not license_guard.enforce_license(allow_network=True):
            sys.exit(2)
        import alyan_mtproto
        alyan_mtproto.main()
    else:
        sys.stderr.write(f"Unknown Alyan runtime entrypoint: {mode}\n")
        sys.exit(2)


if __name__ == "__main__":
    dispatch()
