import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';

export type IntroPhase = 'intro' | 'transition' | 'ready';

let introStartedThisLoad = false;
export function shouldPlayCharacterIntro() {
  return !introStartedThisLoad
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    && !window.location.hash;
}

interface CharacterIntroProps {
  phase: IntroPhase;
  onPhaseChange: (phase: IntroPhase) => void;
  heroRef: RefObject<HTMLElement | null>;
  artRef: RefObject<HTMLDivElement | null>;
  headingRef: RefObject<HTMLHeadingElement | null>;
  name: string;
}
interface Pose { x: number; y: number; scale: number }
interface SceneGeometry { start: Pose; zoom: Pose; end: Pose }

const WIDTH = 1280;
const HEIGHT = 720;
const PORTRAIT_TOP = 35;
const PORTRAIT_SCALE = (HEIGHT - PORTRAIT_TOP) / 1536;
const PORTRAIT_LEFT = 725 - 501.5 * PORTRAIT_SCALE;
const FINAL_ART_WIDTH = 798 * PORTRAIT_SCALE;
const BACKGROUND = '#5A1428';
const EASE = [0.22, 1, 0.36, 1] as const;
const ZOOM_END = 0.22;
// Seconds in the source clip, matched to its three speaking/mouth-motion beats.
const SUBTITLE_CUES = [
  { start: 0.8, end: 1.52, text: 'OO,' },
  { start: 4.4, end: 5.62, text: 'HI!' },
  { start: 6.64, end: 7.58, text: 'Nice to Meet You!' },
] as const;

function decodeImage(src: string) {
  const image = new Image();
  image.decoding = 'async';
  image.fetchPriority = 'high';
  image.src = src;
  return image.decode().then(() => image);
}

// Share decoded bitmaps across StrictMode and route returns. Never change an
// image src or replace the visible surface during the animation.
let cutoutPromise: Promise<HTMLImageElement> | undefined;
let portraitPromise: Promise<HTMLImageElement> | undefined;
let firstFramePromise: Promise<HTMLImageElement> | undefined;
function getCutout() {
  return cutoutPromise ??= decodeImage('/media/character-final-transparent.webp')
    .catch(() => decodeImage('/media/character-final-transparent.png'));
}
function getFirstFrame() {
  return firstFramePromise ??= decodeImage('/media/character-first-frame.webp');
}
function getPortrait() {
  return portraitPromise ??= decodeImage('/media/hero-final-supplied.png')
    .catch(() => decodeImage('/media/hero-final-supplied.webp'));
}

export function CharacterIntro({ phase, onPhaseChange, heroRef, artRef, headingRef, name }: CharacterIntroProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const subtitleCueRef = useRef(-1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const cutoutRef = useRef<HTMLImageElement | null>(null);
  const portraitRef = useRef<HTMLImageElement | null>(null);
  const firstFrameRef = useRef<HTMLImageElement | null>(null);
  const frozenFrameRef = useRef<HTMLCanvasElement | null>(null);
  const paintedStillRef = useRef<'cutout' | 'portrait' | null>(null);
  const frameRequestRef = useRef<number | undefined>(undefined);
  const rafRef = useRef<number | undefined>(undefined);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mountedRef = useRef(false);
  const phaseRef = useRef(phase);
  const handoffPendingRef = useRef(false);
  const lastTimeRef = useRef(-1);
  const wasBusyRef = useRef(phase !== 'ready');
  const [geometry, setGeometry] = useState<SceneGeometry | null>(null);
  const [subtitle, setSubtitle] = useState('');
  const progress = useMotionValue(phase === 'ready' ? 1 : 0);
  const portraitMix = useMotionValue(phase === 'ready' ? 1 : 0);
  const busy = phase !== 'ready';
  const hasVideo = phase !== 'ready';
  const subtitleLead = subtitle === 'Nice to Meet You!' ? 'Nice to ' : subtitle.slice(0, -1);

  useLayoutEffect(() => { phaseRef.current = phase; }, [phase]);

  const syncSubtitleAt = useCallback((mediaTime: number) => {
    const index = phaseRef.current === 'intro' && !handoffPendingRef.current
      ? SUBTITLE_CUES.findIndex(cue => mediaTime >= cue.start && mediaTime < cue.end)
      : -1;
    // Update React only at cue boundaries; the canvas keeps its bitmap/layer.
    if (index !== subtitleCueRef.current) {
      subtitleCueRef.current = index;
      setSubtitle(index < 0 ? '' : SUBTITLE_CUES[index].text);
    }
  }, []);

  useEffect(() => {
    const hero = heroRef.current;
    const art = artRef.current;
    if (!hero || !art) return;
    const measure = () => {
      const bounds = hero.getBoundingClientRect();
      const target = art.getBoundingClientRect();
      const width = bounds.width;
      const height = Math.min(bounds.height, window.innerHeight);
      const narrow = width < 900;
      const scale = narrow
        ? Math.min(height * 0.88 / HEIGHT, width / 480)
        : Math.max(width / WIDTH, height / HEIGHT);
      const anchor = narrow ? 820 : WIDTH / 2;
      const zoomScale = scale * 0.96;
      const endScale = Math.min(target.height / HEIGHT, target.width / FINAL_ART_WIDTH, zoomScale);
      setGeometry({
        start: { x: width / 2 - anchor * scale, y: (height - HEIGHT * scale) / 2, scale },
        zoom: { x: width / 2 - anchor * zoomScale, y: (height - HEIGHT * zoomScale) / 2, scale: zoomScale },
        end: {
          x: target.left - bounds.left + target.width / 2 - 725 * endScale,
          y: target.top - bounds.top + (target.height - HEIGHT * endScale) / 2,
          scale: endScale,
        },
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hero);
    observer.observe(art);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [heroRef, artRef]);

  const x = useTransform(progress, [0, ZOOM_END, 1], [geometry?.start.x ?? 0, geometry?.zoom.x ?? 0, geometry?.end.x ?? 0]);
  const y = useTransform(progress, [0, ZOOM_END, 1], [geometry?.start.y ?? 0, geometry?.zoom.y ?? 0, geometry?.end.y ?? 0]);
  const scale = useTransform(progress, [0, ZOOM_END, 1], [geometry?.start.scale ?? 1, geometry?.zoom.scale ?? 1, geometry?.end.scale ?? 1]);

  const paint = useCallback((value = progress.get()) => {
    const isCutoutOnly = (phaseRef.current !== 'intro' || handoffPendingRef.current) && value >= 0.18;
    const blend = portraitRef.current ? portraitMix.get() : 0;
    const still = isCutoutOnly ? (blend === 0 ? 'cutout' : blend === 1 ? 'portrait' : null) : null;
    // After the background has dissolved, movement needs only a GPU transform.
    // Keep the existing canvas bitmap untouched for the rest of the move.
    if (still && cutoutRef.current && paintedStillRef.current === still) return;
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    paintedStillRef.current = null;

    if (phaseRef.current === 'intro' && !handoffPendingRef.current) {
      const video = videoRef.current;
      if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) context.drawImage(video, 0, 0, WIDTH, HEIGHT);
      else if (firstFrameRef.current) context.drawImage(firstFrameRef.current, 0, 0);
      else { context.fillStyle = BACKGROUND; context.fillRect(0, 0, WIDTH, HEIGHT); }
      return;
    }

    const cutout = cutoutRef.current;
    if (!cutout) {
      // Hold the last *painted* video frame until the alpha asset is decoded.
      if (phaseRef.current !== 'ready' && frozenFrameRef.current) context.drawImage(frozenFrameRef.current, 0, 0);
      return;
    }
    const backgroundOpacity = Math.max(0, 1 - value / 0.18);
    if (backgroundOpacity > 0 && frozenFrameRef.current) {
      context.globalAlpha = backgroundOpacity;
      context.drawImage(frozenFrameRef.current, 0, 0);
    }
    context.globalAlpha = 1 - blend;
    if (blend < 1) context.drawImage(cutout, 0, 0);
    if (portraitRef.current && blend > 0) {
      // Add weighted premultiplied pixels: overlapping opaque parts stay
      // opaque, avoiding the dimming of two source-over opacity fades.
      context.globalCompositeOperation = blend === 1 ? 'source-over' : 'lighter';
      context.globalAlpha = blend;
      context.drawImage(portraitRef.current, PORTRAIT_LEFT, PORTRAIT_TOP, 1024 * PORTRAIT_SCALE, HEIGHT - PORTRAIT_TOP);
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    if (still) paintedStillRef.current = still;
  }, [progress, portraitMix]);

  const stopVideoFrames = useCallback(() => {
    if (frameRequestRef.current !== undefined) videoRef.current?.cancelVideoFrameCallback(frameRequestRef.current);
    if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    frameRequestRef.current = undefined;
    rafRef.current = undefined;
  }, []);

  const startVideoFrames = useCallback(() => {
    stopVideoFrames();
    const draw = (_now?: number, metadata?: VideoFrameCallbackMetadata) => {
      const video = videoRef.current;
      if (!video || phaseRef.current !== 'intro' || handoffPendingRef.current) return;
      paint();
      syncSubtitleAt(metadata?.mediaTime ?? video.currentTime);
      if (typeof video.requestVideoFrameCallback === 'function') frameRequestRef.current = video.requestVideoFrameCallback(draw);
      else rafRef.current = requestAnimationFrame(draw);
    };
    draw();
  }, [paint, syncSubtitleAt, stopVideoFrames]);

  const reveal = useCallback(async () => {
    if (phaseRef.current !== 'intro' || handoffPendingRef.current) return;
    handoffPendingRef.current = true;
    syncSubtitleAt(-1);
    clearTimeout(watchdogRef.current);
    stopVideoFrames();
    const frozen = document.createElement('canvas');
    frozen.width = WIDTH;
    frozen.height = HEIGHT;
    const video = videoRef.current;
    const context = frozen.getContext('2d');
    if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) context?.drawImage(video, 0, 0, WIDTH, HEIGHT);
    else if (canvasRef.current) context?.drawImage(canvasRef.current, 0, 0);
    frozenFrameRef.current = frozen;
    video?.pause();
    paint();
    try {
      const [cutout, portrait] = await Promise.all([getCutout(), getPortrait().catch(() => null)]);
      cutoutRef.current = cutout;
      portraitRef.current = portrait;
    } catch {
      // Both image formats failed: release the portfolio rather than lock it.
      if (mountedRef.current) { phaseRef.current = 'ready'; portraitMix.set(1); progress.set(1); paint(); onPhaseChange('ready'); }
      return;
    }
    if (!mountedRef.current || phaseRef.current !== 'intro') return;
    phaseRef.current = 'transition';
    paint();
    onPhaseChange('transition');
  }, [paint, progress, portraitMix, syncSubtitleAt, stopVideoFrames, onPhaseChange]);

  const skip = useCallback(() => {
    clearTimeout(watchdogRef.current);
    handoffPendingRef.current = true;
    syncSubtitleAt(-1);
    phaseRef.current = 'ready';
    stopVideoFrames();
    videoRef.current?.pause();
    portraitMix.set(1);
    progress.set(1);
    paint();
    onPhaseChange('ready');
  }, [progress, portraitMix, paint, syncSubtitleAt, stopVideoFrames, onPhaseChange]);

  const armWatchdog = useCallback(() => {
    if (phaseRef.current !== 'intro' || handoffPendingRef.current) return;
    clearTimeout(watchdogRef.current);
    watchdogRef.current = setTimeout(() => { void reveal(); }, 6500);
  }, [reveal]);

  useEffect(() => {
    mountedRef.current = true;
    introStartedThisLoad = true;
    let active = true;
    paint();
    void getCutout().then(image => { if (active) { cutoutRef.current = image; paint(); } }).catch(() => {});
    void getPortrait().then(image => { if (active) { portraitRef.current = image; paint(); } }).catch(() => {});
    if (phaseRef.current === 'intro') {
      void getFirstFrame().then(image => { if (active) { firstFrameRef.current = image; paint(); } }).catch(() => {});
    }
    const unsubscribe = progress.on('change', paint);
    const unsubscribePortrait = portraitMix.on('change', () => paint());
    return () => { active = false; mountedRef.current = false; unsubscribe(); unsubscribePortrait(); stopVideoFrames(); clearTimeout(watchdogRef.current); };
  }, [paint, progress, portraitMix, stopVideoFrames]);

  useEffect(() => {
    if (phase !== 'intro') return;
    armWatchdog();
    return () => clearTimeout(watchdogRef.current);
  }, [phase, armWatchdog]);

  useEffect(() => {
    if (phase !== 'transition') return;
    // First zoom gently and dissolve just the old background. Only the
    // transparent character moves right, on the same permanent canvas.
    const controls = animate(progress, [0, ZOOM_END, 1], {
      duration: 2.2,
      times: [0, 0.22, 1],
      ease: [EASE, EASE],
      onComplete: () => onPhaseChange('ready'),
    });
    const portraitControls = animate(portraitMix, 1, { delay: 1.35, duration: 0.45, ease: EASE });
    return () => { controls.stop(); portraitControls.stop(); };
  }, [phase, progress, portraitMix, onPhaseChange]);

  useLayoutEffect(() => {
    if (!busy) return;
    const previousOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.style.scrollbarGutter = 'stable';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    skipRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;
      window.history.scrollRestoration = previousRestoration;
    };
  }, [busy]);

  useEffect(() => {
    if (!busy && wasBusyRef.current) headingRef.current?.focus({ preventScroll: true });
    wasBusyRef.current = busy;
  }, [busy, headingRef]);

  useEffect(() => {
    if (!busy) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onPreferenceChange = () => { if (preference.matches) skip(); };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skip();
      if (event.key === 'Tab') { event.preventDefault(); skipRef.current?.focus(); }
    };
    preference.addEventListener('change', onPreferenceChange);
    window.addEventListener('keydown', onKeyDown);
    return () => { preference.removeEventListener('change', onPreferenceChange); window.removeEventListener('keydown', onKeyDown); };
  }, [busy, skip]);

  return (
    <>
      <div className="character-scene" style={{ visibility: geometry ? 'visible' : 'hidden' }}>
        <motion.div className="character-scene__media" style={{ x, y, scale }}>
          <canvas ref={canvasRef} className="character-scene__surface" width={WIDTH} height={HEIGHT}
            role="img" aria-label={`The original 3D character welcoming visitors to ${name}'s portfolio`} />
        </motion.div>
      </div>
      {hasVideo && (
        <video ref={videoRef} className="character-scene__decoder" src="/media/character-intro.mp4"
          autoPlay muted playsInline preload="auto" disablePictureInPicture aria-hidden="true" tabIndex={-1}
          onLoadedData={event => { if (phaseRef.current === 'intro' && !handoffPendingRef.current) event.currentTarget.play().catch(() => { void reveal(); }); }}
          onPlaying={() => { startVideoFrames(); armWatchdog(); }} onWaiting={armWatchdog}
          onSeeked={event => {
            if (phaseRef.current === 'intro' && !handoffPendingRef.current) {
              paint();
              syncSubtitleAt(event.currentTarget.currentTime);
            }
          }}
          onTimeUpdate={event => {
            if (phaseRef.current !== 'intro' || handoffPendingRef.current) return;
            const time = event.currentTarget.currentTime;
            if (time > lastTimeRef.current) { lastTimeRef.current = time; armWatchdog(); }
          }}
          onEnded={() => { void reveal(); }} onError={() => { void reveal(); }} />
      )}
      {busy && (
        <div className="character-intro" role="dialog" aria-modal="true" aria-label="Character introduction. You can skip the intro with Escape.">
          <button ref={skipRef} type="button" className="character-intro__skip" onClick={skip}>Skip intro</button>
          <motion.p className="character-intro__subtitle" role="status" aria-live="polite" aria-atomic="true" initial={false}
            animate={{ opacity: subtitle && phase === 'intro' ? 1 : 0 }} transition={{ duration: 0.1 }}>
            {subtitleLead}<span className="character-intro__subtitle-accent">{subtitle.slice(subtitleLead.length)}</span>
          </motion.p>
        </div>
      )}
    </>
  );
}
