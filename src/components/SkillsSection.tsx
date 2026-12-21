import React from 'react';
import { FadeIn } from './FadeIn';
import { usePortfolio } from '../context/PortfolioContext';
import { Code2, Server, Cpu, Globe } from 'lucide-react';
import { BorderGlow } from './BorderGlow';
import type { SkillCategory } from '../types/portfolio';

const categoryIcons: Record<SkillCategory, React.ReactNode> = {
  Frontend: <Code2 className="w-6 h-6 text-champagne" />,
  Backend: <Server className="w-6 h-6 text-champagne" />,
  AI: <Cpu className="w-6 h-6 text-jade" />,
  Development: <Globe className="w-6 h-6 text-champagne" />,
};

const categoryLabels: Record<SkillCategory, string> = {
  Frontend: 'Frontend Development',
  Backend: 'Backend Development',
  AI: 'Generative AI',
  Development: 'Web & System Development',
};

export const SkillsSection: React.FC = () => {
  const { skills } = usePortfolio();

  const categories: SkillCategory[] = ['Frontend', 'Backend', 'AI', 'Development'];

  return (
    <section
      id="skills"
      className="relative bg-canvas text-champagne px-5 sm:px-8 md:px-10 py-20 sm:py-24 md:py-32 border-t border-outline overflow-hidden"
    >
      <div className="max-w-6xl mx-auto">
        {/* Heading */}
        <FadeIn delay={0} y={40}>
          <h2 className="hero-heading font-black uppercase text-center text-[clamp(3rem,12vw,160px)] leading-none mb-16 sm:mb-20 md:mb-24 select-none">
            Skills
          </h2>
        </FadeIn>

        {/* Skill Category Cards Grid */}
        {skills.length === 0 && <p className="text-center text-muted">Skills will appear here when published.</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          {categories.map((cat, catIdx) => {
            const catSkills = skills.filter((s) => s.category === cat);
            if (catSkills.length === 0) return null;

            return (
              <FadeIn key={cat} delay={catIdx * 0.15} y={30}>
                <BorderGlow
                  backgroundColor="#7A2338"
                  borderRadius={34}
                  edgeSensitivity={25}
                  glowColor="154 60 65"
                  glowRadius={36}
                  glowIntensity={1.1}
                  colors={['#7FD1AE', '#065f46', '#34d399']}
                  fillOpacity={0.4}
                  className="shadow-sm group"
                >
                  <div className="p-6 sm:p-8">
                    {/* Card Header */}
                    <div className="flex items-center gap-4 mb-6 border-b border-outline pb-4">
                      <div className="p-3 rounded-2xl bg-surface-raised border border-outline group-hover:scale-110 transition-transform">
                        {categoryIcons[cat]}
                      </div>
                      <div>
                        <span className="text-xs uppercase tracking-widest text-muted font-light">
                          Specialization
                        </span>
                        <h3 className="text-xl sm:text-2xl font-bold uppercase tracking-tight text-champagne">
                          {categoryLabels[cat]}
                        </h3>
                      </div>
                    </div>

                    {/* Skills Badges */}
                    <div className="flex flex-wrap gap-2.5 sm:gap-3">
                      {catSkills.map((sk) => (
                        <span
                          key={sk.id}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium uppercase tracking-wider bg-surface-raised text-champagne border border-outline hover:border-jade hover:bg-jade/10 transition-all duration-200"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-jade" />
                          {sk.name}
                          {sk.level && (
                            <span className="text-[10px] text-muted font-light border-l border-outline pl-2">
                              {sk.level}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                </BorderGlow>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
};
