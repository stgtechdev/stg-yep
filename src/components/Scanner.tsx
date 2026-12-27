"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";

const REPEAT_MS = 4000; // cùng một mã nằm trước camera chỉ gửi một lần
const SCAN_EVERY_MS = 100;
const SCAN_SIZE = 600;

export function Scanner({ onScan }: { onScan: (text: string) => Promise<void> }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const run = useRef(0);
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [error, setError] = useState("");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState("");

  const stop = useCallback(() => {
    run.current++;
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState("off");
  }, []);

  useEffect(() => stop, [stop]);

  function scanLoop(id: number) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SCAN_SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let last = { text: "", at: 0 };

    const tick = async () => {
      const v = video.current;
      if (id !== run.current || !v) return;
      if (v.readyState >= 2 && v.videoWidth) {
        // Lấy đúng phần hình vuông ở giữa, khớp với những gì người quét nhìn thấy
        const side = Math.min(v.videoWidth, v.videoHeight);
        ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, SCAN_SIZE, SCAN_SIZE);
        const { data } = ctx.getImageData(0, 0, SCAN_SIZE, SCAN_SIZE);
        const text = jsQR(data, SCAN_SIZE, SCAN_SIZE, { inversionAttempts: "dontInvert" })?.data;
        if (text) {
          const repeated = text === last.text && Date.now() - last.at < REPEAT_MS;
          last = { text, at: Date.now() };
          if (!repeated) {
            await onScan(text);
            last.at = Date.now();
          }
        }
      }
      if (id === run.current) timer.current = setTimeout(tick, SCAN_EVERY_MS);
    };
    tick();
  }

  async function start(deviceId = cameraId) {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Trình duyệt chỉ cho dùng camera khi trang chạy HTTPS. Hãy mở bằng địa chỉ https://");
      return;
    }
    stop();
    const id = run.current;
    setState("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "environment" }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (id !== run.current) return s.getTracks().forEach((t) => t.stop()); // đã rời trang trong lúc mở camera
      stream.current = s;
      s.getVideoTracks()[0].onended = () => {
        if (id !== run.current) return;
        stop();
        setError("Camera vừa bị ngắt. Bấm Bật camera để mở lại.");
      };
      video.current!.srcObject = s;
      await video.current!.play();
      setState("on");
      scanLoop(id);
      setCameras((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"));
    } catch (e) {
      if (id !== run.current) return;
      stop();
      const name = (e as Error).name;
      setError(
        name === "NotAllowedError"
          ? "Chưa được phép dùng camera. Hãy bật quyền camera cho trang này trong cài đặt trình duyệt."
          : name === "NotFoundError"
            ? "Máy này không có camera. Bạn có thể dùng súng quét hoặc tìm khách theo tên."
            : "Không mở được camera. Hãy đóng ứng dụng khác đang dùng camera rồi thử lại.",
      );
    }
  }

  return (
    <section className="panel p-4 sm:p-5">
      <div className="mb-3 flex min-h-11 flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Camera</p>
          <h2 className="font-bold">Quét mã QR</h2>
        </div>
        {cameras.length > 1 && state === "on" && (
          <select
            aria-label="Chọn camera" className="h-11 max-w-44 rounded-lg border border-slate-300 px-2" value={cameraId}
            onChange={(e) => { setCameraId(e.target.value); start(e.target.value); }}
          >
            <option value="">Camera mặc định</option>
            {cameras.map((c) => <option key={c.deviceId} value={c.deviceId}>{c.label || "Camera"}</option>)}
          </select>
        )}
        {state === "on" && <button className="btn-line" onClick={stop}>Tắt camera</button>}
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-[min(100%,56dvh)] overflow-hidden rounded-2xl bg-navy-deep ring-1 ring-navy/20">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {state === "on" && (
          <div className="scan-frame pointer-events-none absolute inset-[12%]">
            <span className="absolute inset-0" />
          </div>
        )}
        {state !== "on" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
            <div>
              {error && <p role="alert" className="mb-4">{error}</p>}
              <button className="btn-red" disabled={state === "starting"} onClick={() => start()}>
                {state === "starting" ? "Đang mở camera..." : "Bật camera"}
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 text-sm text-slate-600">Dùng súng quét: bấm vào ô tìm khách rồi quét, không cần bật camera.</p>
    </section>
  );
}
