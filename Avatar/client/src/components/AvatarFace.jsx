import React, { useEffect, useRef } from "react";

/**
 * Simple canvas avatar:
 * - Blink every 3–6s
 * - Mouth animates when `speaking` or `mouthOpen`>0 (from TTS boundaries)
 * - Outer ring pulses when `listening` is true
 */
export default function AvatarFace({
  size = 72,
  speaking = false,
  listening = false,
  mouthOpen = 0, // 0..1
}) {
  const canvasRef = useRef(null);
  const blinkRef = useRef({ t: 0, next: 2000 + Math.random() * 3000, closing: false, amount: 0 });
  const rafRef = useRef();

  useEffect(() => {
    const cvs = canvasRef.current;
    const ctx = cvs.getContext("2d");

    let last = performance.now();

    const draw = (dt) => {
      const w = cvs.width;
      const h = cvs.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2 - 4;

      // clear
      ctx.clearRect(0, 0, w, h);

      // bg ring (listening pulse)
      if (listening) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6 + pulse * 6, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(59,130,246,0.35)";
        ctx.lineWidth = 6;
        ctx.stroke();
      }

      // head circle
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // simple face tones
      const skin = "#f4cba6";
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.05, r * 0.74, 0, Math.PI * 2);
      ctx.fillStyle = skin;
      ctx.fill();

      // hair cap
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.9, cy - r * 0.2);
      ctx.quadraticCurveTo(cx, cy - r * 1.15, cx + r * 0.95, cy - r * 0.1);
      ctx.lineTo(cx + r * 0.95, cy - r * 0.7);
      ctx.quadraticCurveTo(cx, cy - r * 1.15, cx - r * 0.9, cy - r * 0.65);
      ctx.closePath();
      ctx.fillStyle = "#2a2a2a";
      ctx.fill();

      // blink state
      const blink = blinkRef.current;
      blink.t += dt;
      if (blink.t > blink.next) {
        blink.closing = !blink.closing;
        blink.t = 0;
        blink.next = 120 + Math.random() * 120; // speed of close/open
      }
      // animate eyelid amount 0..1
      if (blink.closing) blink.amount = Math.min(1, blink.amount + dt / 120);
      else blink.amount = Math.max(0, blink.amount - dt / 140);

      // eyes
      const eyeY = cy - r * 0.15;
      const eyeX = r * 0.32;
      const eyeOpen = 1 - blink.amount;
      const eyeH = Math.max(2, 6 * eyeOpen);
      ctx.fillStyle = "#111";
      // left
      ctx.beginPath();
      ctx.ellipse(cx - eyeX, eyeY, 7, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
      // right
      ctx.beginPath();
      ctx.ellipse(cx + eyeX, eyeY, 7, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();

      // mouth (lip-sync): map mouthOpen 0..1 to height
      const mY = cy + r * 0.22;
      const mW = r * 0.36;
      const mH = (speaking ? 6 : 2) + mouthOpen * 10;
      ctx.beginPath();
      ctx.ellipse(cx, mY, mW, Math.max(2, mH), 0, 0, Math.PI * 2);
      ctx.fillStyle = "#c0392b";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, mY, mW, Math.max(2, mH), 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,.3)";
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    const loop = (t) => {
      const dt = t - last;
      last = t;
      draw(dt);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [listening, speaking, mouthOpen]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{
        position: "fixed",
        right: 16,
        bottom: 16,
        zIndex: 2147483647,
        width: size,
        height: size,
        borderRadius: "9999px",
        background: "transparent",
      }}
      aria-label="avatar-face"
    />
  );
}
