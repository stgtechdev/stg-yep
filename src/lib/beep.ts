let ctx: AudioContext | null = null;

/** Tiếng báo để người quét không cần nhìn màn hình: cao là được, hai tiếng trầm là có vấn đề */
export function beep(kind: "ok" | "bad" | "none") {
  if (kind === "none") return;
  try {
    ctx ??= new AudioContext();
    ctx.resume();
    for (const [i, f] of (kind === "ok" ? [1046] : [220, 220]).entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.22;
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  } catch {
    // Không có âm thanh thì vẫn check-in bình thường
  }
}
