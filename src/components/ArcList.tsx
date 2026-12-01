import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, ChevronUp, ChevronDown, ArrowUpRight, Sparkles } from 'lucide-react';
import { LiveProjectButton } from './LiveProjectButton';
import { BorderGlow } from './BorderGlow';
import type { Project } from '../types/portfolio';

interface ArcListProps {
  projects: Project[];
  onOpenDetails: (project: Project) => void;
}

const SLOT_OFFSETS = [-2, -1, 0, 1, 2];

export const ArcList: React.FC<ArcListProps> = ({ projects, onOpenDetails }) => {
  const [virtualIndex, setVirtualIndex] = useState(0);
  const wheelRef = useRef<HTMLDivElement>(null);
  const wheelAccumRef = useRef(0);
  const lastStepTimeRef = useRef(0);

  useEffect(() => {
    const el = wheelRef.current;
    if (!el || projects.length === 0) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = Date.now();
      wheelAccumRef.current += e.deltaY;

      if (Math.abs(wheelAccumRef.current) >= 40 && now - lastStepTimeRef.current >= 120) {
        const direction = wheelAccumRef.current > 0 ? 1 : -1;
        setVirtualIndex((prev) => prev + direction);
        wheelAccumRef.current = 0;
        lastStepTimeRef.current = now;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [projects.length]);

  if (projects.length === 0) {
    return (
      <div className="max-w-4xl mx-auto text-center py-16 rounded-[36px] border border-outline bg-surface/60 text-muted">
        No published projects yet.
      </div>
    );
  }

  const total = projects.length;
  const getProjectAt = (vIdx: number) => projects[((vIdx % total) + total) % total];
  const activeProject = getProjectAt(virtualIndex);
  const activeDisplayIndex = ((virtualIndex % total) + total) % total;
  const primaryImg = activeProject.col2Img || activeProject.thumbnailUrl;
  const techList = activeProject.technologies?.all?.slice(0, 4) ?? [];

  // Tighter circular arc geometry so both top & bottom items frame the center cleanly
  const radius = 280;
  const angleStepDeg = 13;

  const getArcTransform = (offset: number) => {
    const thetaDeg = offset * angleStepDeg;
    const thetaRad = (thetaDeg * Math.PI) / 180;
    const x = radius * (1 - Math.cos(thetaRad));
    const y = radius * Math.sin(thetaRad);
    const absOffset = Math.abs(offset);
    const opacity = offset === 0 ? 1 : absOffset === 1 ? 0.52 : 0.22;
    const scale = offset === 0 ? 1 : absOffset === 1 ? 0.92 : 0.84;

    return { x, y, rotate: thetaDeg, opacity, scale };
  };

  return (
    <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
      {/* Left: Presentable Framed Project Preview Card */}
      <div className="lg:col-span-6 flex justify-center lg:justify-end">
        <BorderGlow
          className="w-full max-w-[440px] shadow-2xl shadow-canvas/80"
          backgroundColor="#7A2338"
          borderRadius={34}
          edgeSensitivity={25}
          glowColor="154 60 65"
          glowRadius={36}
          glowIntensity={1.15}
          coneSpread={28}
          colors={['#7FD1AE', '#065f46', '#34d399']}
          fillOpacity={0.45}
        >
          <div className="p-3.5 sm:p-4 relative overflow-hidden">
            {/* Subtle ambient jade glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full bg-jade/10 blur-3xl"
            />

          {/* Image Frame with Blur Crossfade */}
          <div
            onClick={() => onOpenDetails(activeProject)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenDetails(activeProject);
              }
            }}
            aria-label={`View details for ${activeProject.name}`}
            className="relative w-full aspect-[4/3] rounded-[24px] overflow-hidden bg-surface-raised border border-outline/50 cursor-pointer group focus:outline-none"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.img
                key={`${activeProject.id}-${virtualIndex}`}
                src={primaryImg}
                alt={activeProject.name}
                initial={{ opacity: 0, scale: 1.07, filter: 'blur(14px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.97, filter: 'blur(14px)' }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </AnimatePresence>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/85 via-canvas/15 to-transparent"
            />

            {/* Top-left Index & Featured Badge */}
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-canvas/80 backdrop-blur-md border border-outline/70 text-champagne text-[11px] font-bold tracking-widest">
                {String(activeDisplayIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
              </span>
              {activeProject.featured && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-canvas/80 backdrop-blur-md border border-jade/40 text-jade text-[10px] uppercase tracking-widest font-semibold">
                  <Sparkles className="w-3 h-3" /> Featured
                </span>
              )}
            </div>

            {/* Bottom-right Hover Cue */}
            <div className="absolute bottom-3.5 right-3.5 opacity-90 group-hover:opacity-100 transition-opacity">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-canvas/85 backdrop-blur-md border border-outline group-hover:border-jade text-champagne group-hover:text-jade text-[11px] uppercase tracking-widest font-medium transition-colors">
                Explore <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          {/* Card Content Footer */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeProject.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="px-2 pt-4 pb-1 space-y-3.5"
            >
              <div>
                <span className="text-[11px] uppercase tracking-widest text-jade font-semibold">
                  {activeProject.category}
                </span>
                <h4 className="text-lg sm:text-xl font-bold uppercase tracking-tight text-champagne mt-0.5">
                  {activeProject.name}
                </h4>
                {activeProject.shortDescription && (
                  <p className="text-xs sm:text-sm text-muted/85 font-light leading-relaxed mt-1 line-clamp-2">
                    {activeProject.shortDescription}
                  </p>
                )}
              </div>

              {techList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {techList.map((tech) => (
                    <span
                      key={tech}
                      className="px-2.5 py-1 rounded-full text-[10px] font-medium uppercase tracking-wider bg-surface-raised border border-outline/80 text-champagne/90"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <BorderGlow
                  inline
                  backgroundColor="#872940"
                  borderRadius={9999}
                  edgeSensitivity={15}
                  glowColor="154 60 65"
                  glowRadius={22}
                  glowIntensity={1.15}
                  colors={['#7FD1AE', '#065f46', '#34d399']}
                  fillOpacity={0.35}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDetails(activeProject)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full text-champagne font-medium uppercase tracking-wider text-xs px-4 py-2 hover:bg-champagne/10 transition-colors cursor-pointer"
                  >
                    Details <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </BorderGlow>
                {activeProject.links?.live && (
                  <LiveProjectButton href={activeProject.links.live} />
                )}
              </div>
            </motion.div>
          </AnimatePresence>
          </div>
        </BorderGlow>
      </div>

      {/* Right: Continuous Circular Arc Wheel */}
      <div
        ref={wheelRef}
        role="listbox"
        aria-label="Projects"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setVirtualIndex((prev) => prev + 1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setVirtualIndex((prev) => prev - 1);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            onOpenDetails(activeProject);
          }
        }}
        style={{
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)',
        }}
        className="lg:col-span-6 relative h-[380px] sm:h-[440px] flex items-center justify-start focus:outline-none select-none overflow-hidden px-2"
      >
        <div className="relative w-full h-full flex items-center">
          <AnimatePresence initial={false}>
            {SLOT_OFFSETS.map((slotOffset) => {
              const vIdx = virtualIndex + slotOffset;
              const project = getProjectAt(vIdx);
              const isActive = slotOffset === 0;
              const arc = getArcTransform(slotOffset);
              const enterArc = getArcTransform(slotOffset > 0 ? 3 : -3);

              return (
                <motion.button
                  key={vIdx}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onClick={() => {
                    if (isActive) {
                      onOpenDetails(project);
                    } else {
                      setVirtualIndex(vIdx);
                    }
                  }}
                  initial={{
                    x: enterArc.x,
                    y: enterArc.y,
                    rotate: enterArc.rotate,
                    opacity: 0,
                    scale: 0.8,
                  }}
                  animate={{
                    x: arc.x,
                    y: arc.y,
                    rotate: arc.rotate,
                    opacity: arc.opacity,
                    scale: arc.scale,
                  }}
                  exit={{
                    x: enterArc.x,
                    y: enterArc.y,
                    rotate: enterArc.rotate,
                    opacity: 0,
                    scale: 0.8,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 190,
                    damping: 25,
                    mass: 0.75,
                  }}
                  style={{
                    originX: 0,
                    originY: 0.5,
                  }}
                  className="absolute left-0 max-w-[92%] flex items-start gap-2.5 text-left cursor-pointer group focus:outline-none"
                >
                  <span
                    className={`mt-1.5 shrink-0 transition-all duration-200 ${
                      isActive
                        ? 'opacity-100 translate-x-0 text-jade'
                        : 'opacity-0 -translate-x-2 text-champagne'
                    }`}
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                  </span>

                  <div className="flex flex-col min-w-0">
                    <span
                      className={`text-xl sm:text-2xl md:text-[30px] font-semibold tracking-tight leading-tight truncate transition-colors duration-200 ${
                        isActive
                          ? 'text-champagne'
                          : 'text-champagne/55 group-hover:text-champagne/90'
                      }`}
                    >
                      {project.name}
                    </span>

                    {isActive && (
                      <motion.span
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="text-xs sm:text-sm text-muted/75 font-light tracking-wide mt-0.5 truncate"
                      >
                        {project.category}
                      </motion.span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Subtle Up/Down Wheel Controls */}
        <div className="absolute right-2 bottom-2 flex flex-col gap-2 z-20">
          <BorderGlow
            inline
            backgroundColor="#7A2338"
            borderRadius={9999}
            edgeSensitivity={10}
            glowColor="154 60 65"
            glowRadius={18}
            glowIntensity={1.15}
            colors={['#7FD1AE', '#065f46', '#34d399']}
            fillOpacity={0.35}
          >
            <button
              type="button"
              onClick={() => setVirtualIndex((prev) => prev - 1)}
              aria-label="Rotate arc up"
              className="p-2 rounded-full text-champagne hover:text-jade transition-colors cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </BorderGlow>
          <BorderGlow
            inline
            backgroundColor="#7A2338"
            borderRadius={9999}
            edgeSensitivity={10}
            glowColor="154 60 65"
            glowRadius={18}
            glowIntensity={1.15}
            colors={['#7FD1AE', '#065f46', '#34d399']}
            fillOpacity={0.35}
          >
            <button
              type="button"
              onClick={() => setVirtualIndex((prev) => prev + 1)}
              aria-label="Rotate arc down"
              className="p-2 rounded-full text-champagne hover:text-jade transition-colors cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </BorderGlow>
        </div>
      </div>
    </div>
  );
};
