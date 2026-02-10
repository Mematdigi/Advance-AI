import React, { useEffect, useRef, useState } from "react";

/**
 * Enhanced realistic avatar with:
 * - User's uploaded/generated avatar image
 * - Animated overlay effects (speaking, listening)
 * - Smooth transitions and personality
 */
export default function RealisticAvatar({
  avatarUrl,
  size = 80,
  speaking = false,
  listening = false,
  mouthOpen = 0,
}) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const canvasRef = useRef(null);
  const rafRef = useRef();
  const glowPhaseRef = useRef(0);

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");

    // Load avatar image
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = avatarUrl;
    img.onload = () => setImageLoaded(true);

    const draw = () => {
      const w = cvs.width;
      const h = cvs.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) / 2 - 8;

      ctx.clearRect(0, 0, w, h);

      // Listening pulse ring
      if (listening) {
        glowPhaseRef.current += 0.05;
        const pulse = Math.sin(glowPhaseRef.current) * 0.5 + 0.5;
        const ringRadius = r + 8 + pulse * 8;
        
        const gradient = ctx.createRadialGradient(cx, cy, r, cx, cy, ringRadius);
        gradient.addColorStop(0, "rgba(59, 130, 246, 0)");
        gradient.addColorStop(0.8, `rgba(59, 130, 246, ${0.3 + pulse * 0.3})`);
        gradient.addColorStop(1, "rgba(59, 130, 246, 0)");
        
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Draw avatar image
      if (imageLoaded && img.complete) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        
        ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();

        // Border
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = speaking ? "rgba(34, 197, 94, 0.6)" : "rgba(0, 0, 0, 0.15)";
        ctx.lineWidth = speaking ? 4 : 2;
        ctx.stroke();
      } else {
        // Fallback while loading
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#e5e7eb";
        ctx.fill();
      }

      // Speaking indicator (green glow)
      if (speaking) {
        glowPhaseRef.current += 0.08;
        const speakPulse = Math.sin(glowPhaseRef.current) * 0.4 + 0.6;
        
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(34, 197, 94, ${speakPulse * 0.5})`;
        ctx.lineWidth = 6;
        ctx.stroke();
      }

      // Mouth animation overlay (optional visual feedback)
      if (speaking && mouthOpen > 0.3) {
        const mouthY = cy + r * 0.4;
        const mouthSize = 4 + mouthOpen * 6;
        
        ctx.beginPath();
        ctx.arc(cx, mouthY, mouthSize, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(34, 197, 94, 0.3)";
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [avatarUrl, listening, speaking, mouthOpen, imageLoaded]);

  return (
    <div
      style={{
        position: "fixed",
        right: 16,
        bottom: 16,
        zIndex: 2147483647,
        width: size,
        height: size,
      }}
    >
      <canvas
        ref={canvasRef}
        width={size * 2}
        height={size * 2}
        style={{
          width: size,
          height: size,
          borderRadius: "9999px",
          background: "transparent",
          cursor: "pointer",
        }}
        aria-label="AI Avatar Assistant"
      />
    </div>
  );
}