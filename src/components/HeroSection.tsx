import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ContactButton } from './ContactButton';
import { BrandLogo } from './BrandLogo';
import { CharacterIntro, shouldPlayCharacterIntro } from './CharacterIntro';
import type { IntroPhase } from './CharacterIntro';
import { usePortfolio } from '../context/PortfolioContext';
import './HeroSection.css';

const navItems = [
  { label: 'About', href: '#about' },
  { label: 'Skills', href: '#skills' },
  { label: 'Services', href: '#services' },
  { label: 'Projects', href: '#projects' },
  { label: 'Contact', href: '#contact' },
];

export function HeroSection({ onIntroActiveChange }: { onIntroActiveChange: (active: boolean) => void }) {
  const { about } = usePortfolio();
  const [phase, setPhase] = useState<IntroPhase>(() => shouldPlayCharacterIntro() ? 'intro' : 'ready');
  const [animateReveal] = useState(() => phase === 'intro');
  const heroRef = useRef<HTMLElement>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const revealed = phase !== 'intro';
  const busy = phase !== 'ready';
  const duration = animateReveal && busy ? 0.85 : 0;
  const entrance = (delay: number) => ({ duration, delay: duration ? delay : 0, ease: [0.22, 1, 0.36, 1] as const });

  useLayoutEffect(() => { onIntroActiveChange(busy); }, [busy, onIntroActiveChange]);

  return (
    <section ref={heroRef} className="portfolio-hero bg-canvas" aria-label="Introduction" data-intro-phase={phase}>
      <CharacterIntro phase={phase} onPhaseChange={setPhase} heroRef={heroRef} artRef={artRef} headingRef={headingRef} name={about.name} />
      <motion.header className="portfolio-hero__header" inert={busy} initial={false}
        animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : -28 }} transition={entrance(0.7)}>
        <nav className="portfolio-hero__nav" aria-label="Portfolio navigation">
          <a href="/" className="portfolio-hero__brand" aria-label="P. Harsha Siddhartha — home">
            <BrandLogo className="h-16 w-16" alt="" />
          </a>
          <div className="portfolio-hero__nav-links">
            {navItems.map((item, index) => (
              <motion.a key={item.label} href={item.href} initial={false}
                animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : -10 }} transition={entrance(0.8 + index * 0.07)}>
                {item.label}
              </motion.a>
            ))}
          </div>
        </nav>
      </motion.header>
      <div className="portfolio-hero__body">
        <div className="portfolio-hero__copy" inert={busy}>
          <motion.p className="portfolio-hero__education" initial={false}
            animate={{ opacity: revealed ? 1 : 0, x: revealed ? 0 : -36 }} transition={entrance(0.4)}>
            {about.education}
          </motion.p>
          <motion.h1 ref={headingRef} tabIndex={-1} className="portfolio-hero__title hero-heading" initial={false}
            animate={{ opacity: revealed ? 1 : 0, x: revealed ? 0 : -54 }} transition={entrance(0.5)}>
            Hi, I&apos;m <span>{about.name}</span>
          </motion.h1>
          <motion.div initial={false} animate={{ opacity: revealed ? 1 : 0, x: revealed ? 0 : -40 }} transition={entrance(0.65)}>
            <p className="portfolio-hero__specialization">{about.title || about.specialization}</p>
            <p className="portfolio-hero__description">{about.subtitle || about.careerGoal}</p>
          </motion.div>
          <motion.div className="portfolio-hero__action" initial={false}
            animate={{ opacity: revealed ? 1 : 0, x: revealed ? 0 : -24 }} transition={entrance(1.15)}>
            <ContactButton href="/contact" />
            <a className="portfolio-hero__projects" href="#projects">View projects</a>
          </motion.div>
        </div>
        <div ref={artRef} className="portfolio-hero__art" aria-hidden="true" />
      </div>
    </section>
  );
}
