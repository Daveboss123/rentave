"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let active = true;
    QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#17140F", light: "#F5F0E6" },
    }).then(() => { if (active) setFailed(false); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [value, size]);

  if (failed) return <p className="small muted">The QR code could not be drawn. Copy the link instead.</p>;
  return <canvas ref={ref} width={size} height={size} role="img" aria-label="Invitation QR code" />;
}
