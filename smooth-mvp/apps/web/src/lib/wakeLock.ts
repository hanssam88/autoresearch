// iOS 16.4+ Screen Wake Lock. 미지원/실패 시 무음 오디오 루프로 폴백.

type AnyWakeLock = { release: () => Promise<void> };

let sentinel: AnyWakeLock | null = null;
let silentAudio: HTMLAudioElement | null = null;

export async function acquireWakeLock() {
  try {
    const wl = (
      navigator as unknown as {
        wakeLock?: { request: (t: "screen") => Promise<AnyWakeLock> };
      }
    ).wakeLock;
    if (wl) {
      sentinel = await wl.request("screen");
      document.addEventListener("visibilitychange", onVisibility);
      return;
    }
  } catch {
    /* fall through */
  }
  // fallback: 무음 loop 재생. iOS Safari에서 미디어 세션 살림.
  try {
    silentAudio = new Audio(
      // 짧은 무음 wav (1초 mono 16-bit 16kHz)
      "data:audio/wav;base64,UklGRoQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YWAAAAAAA" +
        "A".repeat(200),
    );
    silentAudio.loop = true;
    silentAudio.volume = 0;
    await silentAudio.play();
  } catch {
    /* ignore */
  }
}

async function onVisibility() {
  if (document.visibilityState === "visible" && sentinel === null) {
    try {
      const wl = (
        navigator as unknown as {
          wakeLock?: { request: (t: "screen") => Promise<AnyWakeLock> };
        }
      ).wakeLock;
      if (wl) sentinel = await wl.request("screen");
    } catch {
      /* ignore */
    }
  }
}

export async function releaseWakeLock() {
  document.removeEventListener("visibilitychange", onVisibility);
  if (sentinel) {
    try {
      await sentinel.release();
    } catch {
      /* ignore */
    }
    sentinel = null;
  }
  if (silentAudio) {
    silentAudio.pause();
    silentAudio.src = "";
    silentAudio = null;
  }
}
