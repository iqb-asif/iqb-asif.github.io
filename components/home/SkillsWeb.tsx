
"use client";

import { useEffect, useRef } from "react";
import { skillCategories } from "@/data/skills";

const FLAT_SKILLS: { label: string; cat: number }[] = skillCategories.flatMap((c, ci) =>
  c.skills.map((s) => ({ label: s, cat: ci }))
);

interface Node {
  x: number;
  y: number;
  label: string;
  cat: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
}

export function SkillsWeb({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouse = useRef({ x: -9999, y: -9999, active: false });
  const nodes = useRef<Node[]>([]);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Deterministic initial layout
    function layout() {
      const N = FLAT_SKILLS.length;

      nodes.current = FLAT_SKILLS.map(({ label, cat }, i) => {
        const angle = (i / N) * Math.PI * 2;
        const jitter = ((i * 37) % 10) / 100 - 0.05;
        const radius = 0.34 + ((i % 3) * 0.06);

        const baseVx = (((i * 13) % 7) - 3) * 0.00025;
        const baseVy = (((i * 19) % 7) - 3) * 0.00025;

        return {
          x: 0.5 + Math.cos(angle) * (radius + jitter),
          y: 0.5 + Math.sin(angle) * (radius + jitter) * 0.92,
          label,
          cat,
          vx: baseVx,
          vy: baseVy,
          baseVx,
          baseVy,

          // Individual planetary orbit properties
          orbitAngle: angle,
          orbitRadius: 0.05 + ((i * 17) % 100) / 100 * 0.13,
          orbitSpeed: (0.003 + (i % 5) * 0.0012) * (i % 2 === 0 ? 1 : -1),
        };
      });
    }

    layout();

    function resize() {
      const parent = canvas!.parentElement;
      if (!parent) return;

      width = parent.clientWidth;
      height = parent.clientHeight;

      canvas!.width = width * dpr;
      canvas!.height = height * dpr;

      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;

      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function onMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();

      mouse.current.x = (e.clientX - rect.left) / width;
      mouse.current.y = (e.clientY - rect.top) / height;
      mouse.current.active = true;
    }

    function onLeave() {
      mouse.current.active = false;
    }

    const styles = getComputedStyle(document.documentElement);
    const getColor = (v: string) =>
      styles.getPropertyValue(v).trim();

    // Smooth transition helper
    function smoothstep(min: number, max: number, value: number) {
      const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
      return t * t * (3 - 2 * t);
    }

    function draw() {
      const border = getColor("--border");
      const blue = getColor("--accent-blue");
      const red = getColor("--accent-red");
      const amber = getColor("--accent-amber");

      const catColors = [blue, red, amber, blue, red];

      const textSecondary = getColor("--text-secondary");
      const text = getColor("--text");

      ctx!.clearRect(0, 0, width, height);

      const pts = nodes.current;
      const minDimension = Math.min(width, height);

      const px = (n: Node) => n.x * width;
      const py = (n: Node) => n.y * height;

      const mx = mouse.current.x * width;
      const my = mouse.current.y * height;

      const MOUSE_RADIUS = minDimension * 0.42;

      // ==========================================
      // 1. NODE PHYSICS: ATTRACTION + ORBITAL MOTION
      // ==========================================

      if (!reduceMotion) {
        for (const n of pts) {
          if (mouse.current.active) {
            const dx = mx - px(n);
            const dy = my - py(n);
            const distance = Math.hypot(dx, dy);

            // Attraction gradually weakens with distance
            const attractionFalloff = Math.exp(
              -distance / (minDimension * 0.8)
            );

            // Orbit becomes stronger as nodes approach the mouse
            const orbitBlend =
              1 - smoothstep(0, minDimension * 0.28, distance);

            // Advance each node's individual orbital angle
            n.orbitAngle += n.orbitSpeed;

            // Calculate individual orbital destination
            const orbitRadiusPx = n.orbitRadius * minDimension;

            const orbitX =
              mouse.current.x +
              (Math.cos(n.orbitAngle) * orbitRadiusPx) / width;

            const orbitY =
              mouse.current.y +
              (Math.sin(n.orbitAngle) * orbitRadiusPx) / height;

            // Transition from direct attraction to orbital motion
            const targetX =
              mouse.current.x * (1 - orbitBlend) +
              orbitX * orbitBlend;

            const targetY =
              mouse.current.y * (1 - orbitBlend) +
              orbitY * orbitBlend;

            // Attraction force
            const forceX = (targetX - n.x) * 0.0012 * attractionFalloff;
            const forceY = (targetY - n.y) * 0.0012 * attractionFalloff;

            n.vx = (n.vx + forceX) * 0.90;
            n.vy = (n.vy + forceY) * 0.90;

            // Prevent excessive movement
            const maxSpeed = 0.004;

            n.vx = Math.max(-maxSpeed, Math.min(maxSpeed, n.vx));
            n.vy = Math.max(-maxSpeed, Math.min(maxSpeed, n.vy));

            n.x += n.vx;
            n.y += n.vy;
          } else {
            // Resume natural floating when mouse leaves
            n.vx = n.vx * 0.96 + n.baseVx * 0.04;
            n.vy = n.vy * 0.96 + n.baseVy * 0.04;

            n.x += n.vx;
            n.y += n.vy;
          }

          // Keep nodes within canvas boundaries
          if (n.x < 0.06 || n.x > 0.94) {
            n.vx *= -1;
            n.x = Math.max(0.06, Math.min(0.94, n.x));
          }

          if (n.y < 0.06 || n.y > 0.94) {
            n.vy *= -1;
            n.y = Math.max(0.06, Math.min(0.94, n.y));
          }
        }
      }

      // ==========================================
      // 2. PROXIMITY-BASED HIGHLIGHTING
      // ==========================================

      const strength = pts.map((n) => {
        if (!mouse.current.active) return 0;

        const d = Math.hypot(px(n) - mx, py(n) - my);

        return Math.max(0, 1 - d / MOUSE_RADIUS);
      });

      // ==========================================
      // 3. CONNECTED SKILL NETWORK
      // ==========================================

      for (let i = 0; i < pts.length; i++) {
        const distances = pts
          .map((o, j) => ({
            j,
            d:
              i === j
                ? Infinity
                : Math.hypot(
                    px(pts[i]) - px(o),
                    py(pts[i]) - py(o)
                  ),
          }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 2);

        for (const { j } of distances) {
          const s = Math.max(strength[i], strength[j]);

          const edgeColor =
            catColors[pts[i].cat % catColors.length];

          ctx!.strokeStyle = s > 0.05 ? edgeColor : border;
          ctx!.globalAlpha =
            s > 0.05 ? 0.25 + s * 0.5 : 0.35;

          ctx!.lineWidth = s > 0.3 ? 1.4 : 1;

          ctx!.beginPath();
          ctx!.moveTo(px(pts[i]), py(pts[i]));
          ctx!.lineTo(px(pts[j]), py(pts[j]));
          ctx!.stroke();
        }
      }

      // ==========================================
      // 4. MOUSE-TO-NODE CONNECTIONS
      // ==========================================

      if (mouse.current.active) {
        for (const n of pts) {
          const d = Math.hypot(px(n) - mx, py(n) - my);

          if (d < MOUSE_RADIUS) {
            ctx!.strokeStyle =
              catColors[n.cat % catColors.length];

            ctx!.globalAlpha =
              (1 - d / MOUSE_RADIUS) * 0.5;

            ctx!.lineWidth = 1;

            ctx!.beginPath();
            ctx!.moveTo(px(n), py(n));
            ctx!.lineTo(mx, my);
            ctx!.stroke();
          }
        }
      }

      // ==========================================
      // 5. NODES + SKILL LABELS
      // ==========================================

      ctx!.globalAlpha = 1;

      pts.forEach((n, i) => {
        const s = strength[i];
        const r = 2.5 + s * 2;

        const catColor =
          catColors[n.cat % catColors.length];

        ctx!.fillStyle = s > 0.05 ? catColor : textSecondary;

        ctx!.beginPath();
        ctx!.arc(px(n), py(n), r, 0, Math.PI * 2);
        ctx!.fill();

        ctx!.font = `${s > 0.2 ? "600" : "400"} ${
          10 + s * 1.5
        }px var(--font-mono), monospace`;

        ctx!.fillStyle = s > 0.2 ? text : textSecondary;

        ctx!.globalAlpha = 0.55 + s * 0.45;
        ctx!.textBaseline = "middle";

        const labelX = px(n) + (n.x > 0.5 ? 8 : -8);

        ctx!.textAlign = n.x > 0.5 ? "left" : "right";

        ctx!.fillText(n.label, labelX, py(n));

        ctx!.globalAlpha = 1;
      });

      rafRef.current = requestAnimationFrame(draw);
    }

    resize();
    draw();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);

      ro.disconnect();

      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-label="Interactive diagram of skills"
    />
  );
}
