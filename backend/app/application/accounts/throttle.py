"""Slows down password guessing. Kept in memory: the app runs as a single process."""

import time
from collections.abc import Callable
from threading import Lock


class LoginThrottle:
    def __init__(
        self,
        max_attempts: int = 5,
        window_seconds: int = 300,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._max = max_attempts
        self._window = window_seconds
        self._clock = clock
        self._attempts: dict[str, list[float]] = {}
        self._lock = Lock()

    def attempt(self, key: str) -> bool:
        """Count an attempt before checking the password. False when there were too many."""
        now = self._clock()
        with self._lock:
            self._attempts = {
                k: recent
                for k, times in self._attempts.items()
                if (recent := [t for t in times if now - t < self._window])
            }
            times = self._attempts.setdefault(key, [])
            if len(times) >= self._max:
                return False
            times.append(now)
            return True

    def reset(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)
