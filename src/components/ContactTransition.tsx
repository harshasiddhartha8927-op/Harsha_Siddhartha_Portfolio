import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import './ContactTransition.css';

interface Flight {
  x: number;
  y: number;
  width: number;
  height: number;
  locationKey: string;
}

const ContactTransitionContext = createContext<((event: MouseEvent<HTMLAnchorElement>) => void) | null>(null);

export function useContactTransition() {
  const transition = useContext(ContactTransitionContext);
  if (!transition) throw new Error('Contact links must be inside ContactTransitionProvider.');
  return transition;
}

export function ContactTransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [flight, setFlight] = useState<Flight | null>(null);
  const busy = useRef(false);
  const covered = useRef(false);
  const shouldFocusContact = useRef(false);

  const openContact = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    // Preserve normal browser behavior for opening a link in another tab.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (busy.current || location.pathname === '/contact') return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shouldFocusContact.current = true;
      navigate('/contact');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    busy.current = true;
    covered.current = false;
    setFlight({
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
      width: window.innerWidth,
      height: window.innerHeight,
      locationKey: location.key,
    });
  }, [location.key, location.pathname, navigate]);

  const revealContact = useCallback(() => {
    covered.current = true;
    shouldFocusContact.current = true;
    navigate('/contact');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [navigate]);

  const finish = useCallback(() => {
    busy.current = false;
    setFlight(null);
  }, []);

  useLayoutEffect(() => {
    if (!flight && location.pathname === '/contact' && shouldFocusContact.current) {
      shouldFocusContact.current = false;
      document.querySelector<HTMLElement>('[data-contact-heading]')?.focus({ preventScroll: true });
    }
  }, [flight, location.pathname]);

  // Browser Back/Forward or another navigation can safely interrupt a flight.
  useEffect(() => {
    if (flight && location.key !== flight.locationKey && !(covered.current && location.pathname === '/contact')) {
      busy.current = false;
      setFlight(null);
    }
  }, [flight, location.key, location.pathname]);

  return (
    <ContactTransitionContext.Provider value={openContact}>
      {children}
      {flight && createPortal(
        <ContactTransitionOverlay flight={flight} onCovered={revealContact} onComplete={finish} />,
        document.body,
      )}
    </ContactTransitionContext.Provider>
  );
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const easeInOut = (value: number) => value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2;
const easeOut = (value: number) => 1 - (1 - value) ** 3;

function flightPath({ x, y, width: w, height: h }: Flight) {
  const mirrored = x > w / 2;
  const point = (u: number, v: number) => `${(mirrored ? 1 - u : u) * w},${v * h}`;
  const direction = mirrored ? -1 : 1;
  return `M ${x},${y}
    C ${x + direction * w * 0.12},${Math.max(36, y - h * 0.22)} ${point(0.38, 0.73)} ${point(0.53, 0.66)}
    C ${point(0.79, 0.52)} ${point(0.44, 0.26)} ${point(0.34, 0.48)}
    C ${point(0.24, 0.70)} ${point(0.73, 0.68)} ${point(0.79, 0.31)}`;
}

function ContactTransitionOverlay({ flight, onCovered, onComplete }: {
  flight: Flight;
  onCovered: () => void;
  onComplete: () => void;
}) {
  const maskId = `flight-trail-${useId().replace(/:/g, '')}`;
  const layer = useRef<HTMLDivElement>(null);
  const route = useRef<SVGPathElement>(null);
  const trailReveal = useRef<SVGPathElement>(null);
  const trail = useRef<SVGGElement>(null);
  const plane = useRef<SVGGElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onCovered, onComplete });

  useLayoutEffect(() => {
    callbacks.current = { onCovered, onComplete };
  }, [onCovered, onComplete]);

  useLayoutEffect(() => {
    const path = route.current!;
    const planeElement = plane.current!;
    const sheetElement = sheet.current!;
    const root = document.getElementById('root')!;
    const body = document.body;
    const html = document.documentElement;
    const previous = {
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
      htmlOverflow: html.style.overflow,
      inert: root.inert,
      busy: root.getAttribute('aria-busy'),
    };

    const scrollbar = window.innerWidth - html.clientWidth;
    body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + scrollbar}px`;
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    root.inert = true;
    root.setAttribute('aria-busy', 'true');

    const length = path.getTotalLength();
    trailReveal.current!.style.strokeDasharray = `${length} ${length}`;
    trailReveal.current!.style.strokeDashoffset = `${length}`;
    const end = path.getPointAtLength(length);
    const beforeEnd = path.getPointAtLength(length - 2);
    const endAngle = Math.atan2(end.y - beforeEnd.y, end.x - beforeEnd.x) * 180 / Math.PI;
    // At this scale the paper plane itself covers every corner of the viewport.
    const fullScale = Math.max(flight.width, flight.height) / 8;
    const flightDuration = 2400;
    const zoomDuration = 850;
    const holdDuration = 220;
    const revealDuration = 1400;
    const revealAt = flightDuration + zoomDuration + holdDuration;
    const startedAt = performance.now();
    let frame = 0;
    let hasNavigated = false;
    let lastAngle: number | null = null;

    const tick = (now: number) => {
      const elapsed = now - startedAt;

      if (elapsed < flightDuration) {
        layer.current!.dataset.phase = 'flight';
        const time = clamp(elapsed / flightDuration);
        const progress = time * time * (3 - 2 * time);
        const distance = length * progress;
        const position = path.getPointAtLength(distance);
        const ahead = path.getPointAtLength(Math.min(length, distance + 2));
        let angle = Math.atan2(ahead.y - position.y, ahead.x - position.x) * 180 / Math.PI;
        if (lastAngle !== null) {
          while (angle - lastAngle > 180) angle -= 360;
          while (angle - lastAngle < -180) angle += 360;
        }
        lastAngle = angle;
        const scale = 0.42 + 0.70 * easeOut(time);
        planeElement.setAttribute('transform', `translate(${position.x} ${position.y}) rotate(${angle}) scale(${scale})`);
        planeElement.style.opacity = `${clamp(time * 12)}`;
        trailReveal.current!.style.strokeDashoffset = `${length - Math.max(0, distance - 24)}`;
        backdrop.current!.style.opacity = `${0.12 * easeOut(time)}`;
      } else if (elapsed < flightDuration + zoomDuration) {
        layer.current!.dataset.phase = 'zoom';
        const time = clamp((elapsed - flightDuration) / zoomDuration);
        const position = easeInOut(time);
        // Exponential growth makes the plane appear to fly toward the camera.
        const scale = 1.12 * (fullScale / 1.12) ** (time ** 1.6);
        const x = end.x + (flight.width / 2 - end.x) * position;
        const y = end.y + (flight.height / 2 - end.y) * position;
        const startAngle = lastAngle ?? endAngle;
        const targetAngle = startAngle + ((-22 - startAngle + 540) % 360 - 180);
        planeElement.setAttribute('transform', `translate(${x} ${y}) rotate(${startAngle + (targetAngle - startAngle) * position}) scale(${scale})`);
        planeElement.style.opacity = '1';
        trail.current!.style.opacity = `${1 - clamp(time * 2)}`;
        sheetElement.style.opacity = `${clamp((time - 0.82) / 0.18)}`;
      } else {
        sheetElement.style.opacity = '1';
        planeElement.style.opacity = '0';
        if (!hasNavigated) {
          hasNavigated = true;
          callbacks.current.onCovered();
        }

        if (elapsed < revealAt) {
          layer.current!.dataset.phase = 'paper';
        } else {
          layer.current!.dataset.phase = 'reveal';
          const progress = easeInOut(clamp((elapsed - revealAt) / revealDuration));
          sheetElement.style.transform = `translate3d(0, ${-106 * progress}%, 0)`;
          backdrop.current!.style.opacity = `${0.12 * (1 - progress)}`;
        }
      }

      if (elapsed < revealAt + revealDuration) {
        frame = requestAnimationFrame(tick);
      } else {
        callbacks.current.onComplete();
      }
    };

    // A viewport change should finish navigation, rather than crop a stale path.
    const finishForViewportChange = () => {
      if (window.innerWidth === flight.width && window.innerHeight === flight.height) return;
      cancelAnimationFrame(frame);
      if (!hasNavigated) {
        hasNavigated = true;
        callbacks.current.onCovered();
      }
      callbacks.current.onComplete();
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener('resize', finishForViewportChange);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', finishForViewportChange);
      body.style.overflow = previous.overflow;
      body.style.paddingRight = previous.paddingRight;
      html.style.overflow = previous.htmlOverflow;
      root.inert = previous.inert;
      if (previous.busy === null) root.removeAttribute('aria-busy');
      else root.setAttribute('aria-busy', previous.busy);
    };
  }, [flight]);

  const path = flightPath(flight);

  return (
    <div ref={layer} className="contact-transition" data-phase="flight">
      <span className="sr-only" role="status">Opening the contact page.</span>
      <div ref={backdrop} className="contact-transition__backdrop" aria-hidden="true" />
      <svg className="contact-transition__flight" viewBox={`0 0 ${flight.width} ${flight.height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={flight.width} height={flight.height}>
            <path ref={trailReveal} d={path} fill="none" stroke="white" strokeWidth="8" />
          </mask>
        </defs>
        <g ref={trail}>
          <path ref={route} d={path} className="contact-transition__trail" mask={`url(#${maskId})`} />
        </g>
        <g ref={plane} className="contact-transition__plane" transform={`translate(${flight.x} ${flight.y}) scale(0.42)`}>
          <path className="contact-transition__wing-top" d="M -44,-30 L 52,0 L -19,0 Z" />
          <path className="contact-transition__wing-bottom" d="M -19,0 L 52,0 L -44,30 Z" />
          <path className="contact-transition__fold" d="M -19,0 L -27,14 L 52,0 Z" />
          <path className="contact-transition__crease" d="M -44,-30 L 52,0 L -44,30 M -19,0 L 52,0" />
        </g>
      </svg>
      <div ref={sheet} className="contact-transition__paper" aria-hidden="true">
        <div className="contact-transition__paper-fold" />
      </div>
    </div>
  );
}
