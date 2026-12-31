"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  MousePointerClick,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isNewYear2027Active } from "@/config/celebrations";

interface GoldDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  radius: number;
  color: string;
  alpha: number;
  phase: number;
  isTrail: boolean;
}

interface SkySpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  radius: number;
  color: string;
  gravity: number;
  drag: number;
}

interface ScreenBurst {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  isDot: boolean;
}

const GOLD_DOT_COLORS = [
  "#FFF1B8",
  "#FDE047",
  "#FACC15",
  "#EAB308",
  "#D4AF37",
  "#F59E0B",
];

const BURST_COLORS = [
  "#FACC15", // gold
  "#14B8A6", // teal
  "#4285F4", // sapphire blue
  "#34D399", // emerald
  "#FB7185", // coral rose
  "#FFFFFF", // ivory
];

const SEEN_KEY = "f2_ny2027_showcase_seen_v1";
const CURSOR_DISABLED_KEY = "f2_ny2027_cursor_off_v1";
const MAX_SCREEN_PARTICLES = 420;
const emptySubscribe = () => () => {};

function getCountdownParts(now: Date) {
  const target = new Date("2027-01-01T00:00:00+05:30").getTime();
  const diff = target - now.getTime();
  if (diff <= 0) {
    return { arrived: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    arrived: false,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

function formatRoleLabel(role?: string): string {
  if (!role) return "F2 Fintech Team";
  return role
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export default function NewYear2027Celebration() {
  const { user, role } = useAuth();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [inSeason, setInSeason] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [cursorFxOn, setCursorFxOn] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  // Full-screen non-blocking canvas for cursor sparkles, click bursts & ambient fireworks
  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenParticlesRef = useRef<ScreenBurst[]>([]);
  const screenRafRef = useRef<number | null>(null);
  const lastTrailRef = useRef<{ x: number; y: number; ts: number }>({ x: 0, y: 0, ts: 0 });
  const inSeasonRef = useRef(false);
  const cardOpenRef = useRef(false);
  const cursorFxRef = useRef(true);

  // Dedicated midnight-sky stage canvas inside the card for ultra-crisp dotted "2027" + fireworks
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageDotsRef = useRef<GoldDot[]>([]);
  const stageSparksRef = useRef<SkySpark[]>([]);
  const stagePointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -999,
    y: -999,
    active: false,
  });
  const stageClickRef = useRef<{ x: number; y: number } | null>(null);
  const stageReigniteRef = useRef(false);

  const soundOnRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playFestiveChime = useCallback((kind: "pop" | "chime" = "pop") => {
    if (!soundOnRef.current || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const t = ctx.currentTime;
      if (kind === "pop") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(620 + Math.random() * 220, t);
        osc.frequency.exponentialRampToValueAtTime(160, t + 0.14);
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      } else {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, t + idx * 0.07);
          gain.gain.setValueAtTime(0.001, t + idx * 0.07);
          gain.gain.exponentialRampToValueAtTime(0.055, t + idx * 0.07 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.07 + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t + idx * 0.07);
          osc.stop(t + idx * 0.07 + 0.48);
        });
      }
    } catch {
      // ignore audio restrictions
    }
  }, []);

  const pushScreenParticle = useCallback((p: ScreenBurst) => {
    const list = screenParticlesRef.current;
    if (list.length >= MAX_SCREEN_PARTICLES) {
      list.splice(0, list.length - MAX_SCREEN_PARTICLES + 1);
    }
    list.push(p);
  }, []);

  const ensureScreenLoop = useCallback(() => {
    if (screenRafRef.current !== null) return;
    const canvas = screenCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const tick = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const list = screenParticlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        b.prevX = b.x;
        b.prevY = b.y;
        b.vx *= b.drag;
        b.vy = b.vy * b.drag + b.gravity;
        b.x += b.vx;
        b.y += b.vy;
        b.alpha -= b.decay;

        if (b.alpha <= 0.02 || b.y > h + 20) {
          list.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, b.alpha);
        if (b.isDot) {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = b.size;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(b.prevX, b.prevY);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (list.length === 0) {
        screenRafRef.current = null;
        return;
      }

      screenRafRef.current = requestAnimationFrame(tick);
    };

    screenRafRef.current = requestAnimationFrame(tick);
  }, []);

  const spawnScreenBurst = useCallback(
    (x: number, y: number, rayCount = 30) => {
      const c1 = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
      const c2 = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
      for (let i = 0; i < rayCount; i++) {
        const angle = (Math.PI * 2 * i) / rayCount + (Math.random() - 0.5) * 0.3;
        const speed = 1.6 + Math.random() * 4.8;
        const isDot = i % 2 === 0;
        pushScreenParticle({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          alpha: 0.96,
          decay: isDot ? 0.018 + Math.random() * 0.012 : 0.024 + Math.random() * 0.012,
          size: isDot ? 1.8 + Math.random() * 1.6 : 1.3 + Math.random() * 0.9,
          color: Math.random() > 0.35 ? c1 : c2,
          gravity: 0.055,
          drag: 0.945,
          isDot,
        });
      }
      ensureScreenLoop();
    },
    [ensureScreenLoop, pushScreenParticle]
  );

  const spawnCursorTrail = useCallback(
    (x: number, y: number, dx: number, dy: number) => {
      for (let i = 0; i < 2; i++) {
        const color =
          Math.random() > 0.4
            ? GOLD_DOT_COLORS[Math.floor(Math.random() * GOLD_DOT_COLORS.length)]
            : BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
        pushScreenParticle({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          prevX: x,
          prevY: y,
          vx: (Math.random() - 0.5) * 1.1 - dx * 0.04,
          vy: (Math.random() - 0.5) * 1.1 - dy * 0.04 - 0.25,
          alpha: 0.9,
          decay: 0.032,
          size: 1.5 + Math.random() * 1.4,
          color,
          gravity: 0.035,
          drag: 0.95,
          isDot: true,
        });
      }
      ensureScreenLoop();
    },
    [ensureScreenLoop, pushScreenParticle]
  );

  const launchCelebrationSalvo = useCallback(() => {
    if (typeof window === "undefined") return;
    stageReigniteRef.current = true;
    const w = window.innerWidth;
    const h = window.innerHeight;
    spawnScreenBurst(w * 0.22, h * 0.22, 40);
    setTimeout(() => spawnScreenBurst(w * 0.78, h * 0.2, 40), 180);
    setTimeout(() => spawnScreenBurst(w * 0.5, h * 0.14, 44), 340);
    playFestiveChime("chime");
  }, [playFestiveChime, spawnScreenBurst]);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    cardOpenRef.current = cardOpen;
  }, [cardOpen]);

  useEffect(() => {
    cursorFxRef.current = cursorFxOn;
  }, [cursorFxOn]);

  useEffect(() => {
    inSeasonRef.current = inSeason;
  }, [inSeason]);

  // Initial mount season & storage check
  useEffect(() => {
    const initTimer = setTimeout(() => {
      const current = new Date();
      setNow(current);
      const seasonal = isNewYear2027Active(current);
      inSeasonRef.current = seasonal;
      setInSeason(seasonal);

      if (seasonal) {
        try {
          if (localStorage.getItem(CURSOR_DISABLED_KEY) === "1") {
            cursorFxRef.current = false;
            setCursorFxOn(false);
          }
          if (!localStorage.getItem(SEEN_KEY)) {
            setCardOpen(true);
            localStorage.setItem(SEEN_KEY, "1");
          }
        } catch {
          // ignore
        }
      }
    }, 0);

    const onTrigger = () => {
      setNow(new Date());
      setCardOpen(true);
      stageReigniteRef.current = true;
    };
    window.addEventListener("trigger-ny-2027", onTrigger);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener("trigger-ny-2027", onTrigger);
    };
  }, []);

  // Countdown tick while card is open
  useEffect(() => {
    if (!mounted || !cardOpen) return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [mounted, cardOpen]);

  // Esc key to close card cleanly
  useEffect(() => {
    if (!cardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCardOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cardOpen]);

  // Full-screen non-blocking mouse trail & click celebration listener across entire CRM
  useEffect(() => {
    if (!mounted) return;
    const canvas = screenCanvasRef.current;
    const resize = () => {
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const onPointerMove = (e: PointerEvent) => {
      if (!cardOpenRef.current && (!inSeasonRef.current || !cursorFxRef.current)) return;
      const ts = performance.now();
      const prev = lastTrailRef.current;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (ts - prev.ts < 22 || dx * dx + dy * dy < 150) return;
      lastTrailRef.current = { x: e.clientX, y: e.clientY, ts };
      spawnCursorTrail(e.clientX, e.clientY, dx, dy);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!cardOpenRef.current && (!inSeasonRef.current || !cursorFxRef.current)) return;
      spawnScreenBurst(e.clientX, e.clientY, 26);
      playFestiveChime("pop");
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      if (screenRafRef.current !== null) {
        cancelAnimationFrame(screenRafRef.current);
        screenRafRef.current = null;
      }
    };
  }, [mounted, playFestiveChime, spawnCursorTrail, spawnScreenBurst]);

  // Dedicated high-contrast midnight-sky canvas inside the celebration card
  useEffect(() => {
    if (!mounted || !cardOpen) return;
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const buildStageDots = (w: number, h: number) => {
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const octx = off.getContext("2d");
      if (!octx) return;

      octx.clearRect(0, 0, w, h);
      octx.fillStyle = "#ffffff";
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      const fontSize = Math.min(102, Math.max(68, Math.round(w * 0.21)));
      octx.font = `900 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      octx.fillText("2027", w / 2 + 20, h * 0.4);

      const img = octx.getImageData(0, 0, w, h).data;
      const step = w < 420 ? 5 : 4;
      const dots: GoldDot[] = [];

      for (let py = 0; py < h; py += step) {
        for (let px = 0; px < w; px += step) {
          const idx = (py * w + px) * 4 + 3;
          if (img[idx] > 120) {
            dots.push({
              x: -30 - Math.random() * 140,
              y: h * 0.5 + (Math.random() - 0.5) * 90,
              vx: 0,
              vy: 0,
              tx: px + (Math.random() - 0.5) * 1.8,
              ty: py + (Math.random() - 0.5) * 1.8,
              radius: 1.4 + Math.random() * 1.6,
              color: GOLD_DOT_COLORS[Math.floor(Math.random() * GOLD_DOT_COLORS.length)],
              alpha: 0.78 + Math.random() * 0.22,
              phase: Math.random() * Math.PI * 2,
              isTrail: false,
            });
          }
        }
      }

      // Google-style golden confetti swirl flowing in from left
      for (let i = 0; i < 85; i++) {
        const p = i / 85;
        const tx = 20 + p * (w * 0.34) + (Math.random() - 0.5) * 32;
        const ty = h * 0.5 + Math.sin(p * Math.PI * 2.2) * 26 + (Math.random() - 0.5) * 38;
        dots.push({
          x: tx - 90 - Math.random() * 90,
          y: ty + (Math.random() - 0.5) * 60,
          vx: 0,
          vy: 0,
          tx,
          ty,
          radius: 1.4 + Math.random() * 2.3,
          color: GOLD_DOT_COLORS[Math.floor(Math.random() * GOLD_DOT_COLORS.length)],
          alpha: 0.25 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          isTrail: true,
        });
      }

      stageDotsRef.current = dots;
    };

    const spawnStageSkyBurst = (bx: number, by: number, count = 42) => {
      const c1 = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
      const c2 = BURST_COLORS[Math.floor(Math.random() * BURST_COLORS.length)];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 1.2 + Math.random() * 3.8;
        stageSparksRef.current.push({
          x: bx,
          y: by,
          prevX: bx,
          prevY: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.3,
          alpha: 1,
          decay: 0.016 + Math.random() * 0.01,
          radius: 1.4 + Math.random() * 0.8,
          color: Math.random() > 0.35 ? c1 : c2,
          gravity: 0.035,
          drag: 0.95,
        });
      }
    };

    let stageW = 500;
    let stageH = 210;
    const resizeStage = () => {
      const rect = canvas.getBoundingClientRect();
      stageW = Math.max(300, Math.round(rect.width));
      stageH = Math.max(180, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = stageW * dpr;
      canvas.height = stageH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStageDots(stageW, stageH);
    };
    resizeStage();
    window.addEventListener("resize", resizeStage);

    spawnStageSkyBurst(stageW * 0.2, stageH * 0.28, 38);
    setTimeout(() => spawnStageSkyBurst(stageW * 0.82, stageH * 0.26, 42), 220);

    let lastSkyBurst = Date.now();
    let rafId = 0;

    const renderStage = () => {
      ctx.fillStyle = "rgba(7, 11, 24, 0.28)";
      ctx.fillRect(0, 0, stageW, stageH);

      if (stageReigniteRef.current) {
        stageReigniteRef.current = false;
        buildStageDots(stageW, stageH);
        spawnStageSkyBurst(stageW * 0.24, stageH * 0.26, 44);
        spawnStageSkyBurst(stageW * 0.78, stageH * 0.28, 44);
      }

      const ts = Date.now();
      if (ts - lastSkyBurst > 1350) {
        spawnStageSkyBurst(
          stageW * (0.14 + Math.random() * 0.72),
          stageH * (0.16 + Math.random() * 0.42),
          34
        );
        lastSkyBurst = ts;
      }

      // Draw sky firework sparks
      for (let i = stageSparksRef.current.length - 1; i >= 0; i--) {
        const s = stageSparksRef.current[i];
        s.prevX = s.x;
        s.prevY = s.y;
        s.vx *= s.drag;
        s.vy = s.vy * s.drag + s.gravity;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;
        if (s.alpha <= 0.02) {
          stageSparksRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.radius;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(s.prevX, s.prevY);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw golden dotted "2027"
      const ptr = stagePointerRef.current;
      const impulse = stageClickRef.current;
      stageClickRef.current = null;

      for (const dot of stageDotsRef.current) {
        if (impulse) {
          const idx = dot.x - impulse.x;
          const idy = dot.y - impulse.y;
          const dSq = idx * idx + idy * idy;
          if (dSq < 6400 && dSq > 1) {
            const d = Math.sqrt(dSq);
            const push = ((80 - d) / 80) * 7.5;
            dot.vx += (idx / d) * push;
            dot.vy += (idy / d) * push;
          }
        }
        dot.phase += 0.045;
        const fx = Math.cos(dot.phase * 0.8) * (dot.isTrail ? 2.0 : 0.6);
        const fy = Math.sin(dot.phase) * (dot.isTrail ? 2.2 : 0.8);

        dot.vx += (dot.tx + fx - dot.x) * 0.065;
        dot.vy += (dot.ty + fy - dot.y) * 0.065;

        if (ptr.active) {
          const dx = dot.x - ptr.x;
          const dy = dot.y - ptr.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < 2500 && dSq > 1) {
            const d = Math.sqrt(dSq);
            const force = (50 - d) / 50;
            dot.vx += (dx / d) * force * 2.4;
            dot.vy += (dy / d) * force * 2.4;
          }
        }

        dot.vx *= 0.82;
        dot.vy *= 0.82;
        dot.x += dot.vx;
        dot.y += dot.vy;

        const twinkle = 0.82 + 0.18 * Math.sin(dot.phase * 1.6);
        ctx.save();
        ctx.globalAlpha = dot.alpha * twinkle;
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderStage);
    };

    rafId = requestAnimationFrame(renderStage);
    return () => {
      window.removeEventListener("resize", resizeStage);
      cancelAnimationFrame(rafId);
      stageDotsRef.current = [];
      stageSparksRef.current = [];
    };
  }, [mounted, cardOpen]);

  if (!mounted) return null;

  const countdown = getCountdownParts(now);
  const fullName = `${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "Team Member";
  const roleLabel = formatRoleLabel(role);
  const pad = (n: number) => String(n).padStart(2, "0");

  const handleClose = () => {
    setCardOpen(false);
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // ignore
    }
  };

  const handleToggleCursorFx = () => {
    const next = !cursorFxOn;
    setCursorFxOn(next);
    cursorFxRef.current = next;
    try {
      if (next) localStorage.removeItem(CURSOR_DISABLED_KEY);
      else localStorage.setItem(CURSOR_DISABLED_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <>
      {/* Full-Screen Non-Blocking Cursor Sparkles & Click Burst Canvas */}
      <canvas
        ref={screenCanvasRef}
        className="pointer-events-none fixed inset-0 z-[75]"
        aria-hidden="true"
      />

      {/* Non-blocking backdrop wrapper — CRM stays bright, visible & clickable */}
      {cardOpen && (
        <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            className="pointer-events-auto relative w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_32px_90px_-15px_rgba(15,23,42,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Midnight Sky Fireworks & Google-Style Golden Particle "2027" Stage */}
            <div
              className="relative h-52 sm:h-56 w-full overflow-hidden bg-[#070B18] cursor-pointer select-none"
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                stagePointerRef.current = {
                  x: e.clientX - rect.left,
                  y: e.clientY - rect.top,
                  active: true,
                };
              }}
              onPointerLeave={() => {
                stagePointerRef.current.active = false;
              }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                stageClickRef.current = {
                  x: e.clientX - rect.left,
                  y: e.clientY - rect.top,
                };
              }}
            >
              <canvas
                ref={stageCanvasRef}
                className="block h-full w-full"
                aria-hidden="true"
              />

              {/* Top Controls Inside Sky */}
              <div className="pointer-events-none absolute inset-x-4 top-3.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-black/45 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-200 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  F2 Sales &amp; Internal Team · 2027
                </span>

                <div
                  className="pointer-events-auto flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundOn;
                      setSoundOn(next);
                      soundOnRef.current = next;
                      if (next) playFestiveChime("chime");
                    }}
                    title={soundOn ? "Mute celebration audio" : "Enable celebration audio"}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-slate-200 hover:bg-white/15 hover:text-amber-300 transition backdrop-blur-md"
                  >
                    {soundOn ? (
                      <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close New Year card"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-slate-200 hover:bg-white/15 hover:text-white transition backdrop-blur-md"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Crisp Gold-Foil "26 → 27" Balloon + "HAPPY NEW YEAR" Caption inside Sky Stage */}
              <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex flex-col items-center gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="ny-old-year-drop inline-flex items-center rounded-md border border-slate-500/40 bg-slate-800/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-400 line-through">
                    2026
                  </span>
                  <span className="ny-balloon-rise inline-flex items-center gap-1 rounded-full bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-500 px-2.5 py-0.5 text-[11px] font-black text-slate-950 shadow-[0_4px_14px_rgba(250,204,21,0.45)] ring-1 ring-amber-100/70">
                    2027
                  </span>
                </div>
                <span className="ny-gold-sheen bg-clip-text text-xs sm:text-sm font-extrabold uppercase tracking-[0.26em] text-transparent">
                  Happy New Year
                </span>
              </div>
            </div>

            {/* Clean MNC Executive Body */}
            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                    Happy New Year, {fullName}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {roleLabel} · F2 Fintech Family
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {countdown.arrived ? "2027 Live" : "Dec 31, 2026"}
                </span>
              </div>

              <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-600">
                From every dial, follow-up, and sheet worked to every loan disbursed — our sales &amp; internal team made 2026 unforgettable. Wishing you and your family great health and our biggest year together in 2027!
              </p>

              {/* Minimal Architectural Countdown Strip */}
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {countdown.arrived ? "FY 2027 Operational" : "IST Midnight Countdown"}
                </span>
                {countdown.arrived ? (
                  <span className="text-xs font-bold text-emerald-700">
                    Welcome to 2027
                  </span>
                ) : (
                  <span className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-900">
                    {pad(countdown.hours)}h : {pad(countdown.minutes)}m : {pad(countdown.seconds)}s
                  </span>
                )}
              </div>

              {/* Action Controls */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={launchCelebrationSalvo}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    Fireworks
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleCursorFx}
                    title="Toggle cursor sparkle trail & click pops across CRM"
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      cursorFxOn
                        ? "border-slate-300 bg-slate-100 text-slate-800"
                        : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
                    }`}
                  >
                    <MousePointerClick className="h-3.5 w-3.5" />
                    <span>Cursor {cursorFxOn ? "On" : "Off"}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
                >
                  <span>Continue to CRM</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
