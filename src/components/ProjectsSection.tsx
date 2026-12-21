import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FadeIn } from './FadeIn';
import { ArcList } from './ArcList';
import { usePortfolio } from '../context/PortfolioContext';
import { X, ExternalLink } from 'lucide-react';
import { BorderGlow } from './BorderGlow';

export const ProjectsSection: React.FC = () => {
  const { projects } = usePortfolio();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const publishedProjects = projects.filter((p) => p.status === 'published');
  const selectedProject = publishedProjects.find(project => project.id === selectedId);

  return (
    <section
      id="projects"
      className="relative bg-canvas rounded-t-[40px] sm:rounded-t-[50px] md:rounded-t-[60px] -mt-10 sm:-mt-12 md:-mt-14 z-10 px-5 sm:px-8 md:px-10 py-20 sm:py-24 md:py-32"
    >
      {/* Heading */}
      <FadeIn delay={0} y={40}>
        <h2 className="hero-heading font-black uppercase text-center text-[clamp(3rem,12vw,160px)] leading-none mb-16 sm:mb-20 md:mb-28 select-none">
          Project
        </h2>
      </FadeIn>

      {/* Arc List Project Showcase */}
      <ArcList
        projects={publishedProjects}
        onOpenDetails={(p) => setSelectedId(p.id)}
      />

      {/* Project Details Modal */}
      <AnimatePresence>
        {selectedProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/80 backdrop-blur-md overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-4xl my-8"
            >
              <BorderGlow
                backgroundColor="#7A2338"
                borderRadius={30}
                edgeSensitivity={25}
                glowColor="154 60 65"
                glowRadius={36}
                glowIntensity={1.1}
                colors={['#7FD1AE', '#065f46', '#34d399']}
                fillOpacity={0.35}
                className="w-full"
              >
                <div className="relative text-champagne p-6 sm:p-10 max-h-[90vh] overflow-y-auto">
              {/* Close Button */}
              <button
                onClick={() => setSelectedId(null)}
                className="absolute top-6 right-6 p-2 rounded-full bg-surface-raised text-champagne hover:bg-surface-high transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Modal Header */}
              <div className="flex flex-col gap-2 mb-6 border-b border-outline pb-6 pr-10">
                <span className="text-xs uppercase tracking-widest text-jade font-bold">
                  {selectedProject.category}
                </span>
                <h3 className="text-2xl sm:text-4xl font-black uppercase text-champagne">
                  {selectedProject.name}
                </h3>
                <p className="text-sm sm:text-base text-muted font-light">
                  {selectedProject.shortDescription}
                </p>
              </div>

              {/* Main Image */}
              <div className="w-full h-[250px] sm:h-[360px] rounded-2xl overflow-hidden mb-8 bg-surface-raised">
                <img
                  src={selectedProject.col2Img || selectedProject.thumbnailUrl}
                  alt={selectedProject.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Technologies */}
              {selectedProject.technologies?.all && (
                <div className="mb-8">
                  <h4 className="text-xs uppercase tracking-widest text-muted font-bold mb-3">
                    Technologies Used
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedProject.technologies.all.map((tech, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-surface-raised border border-outline text-champagne"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Detailed Description */}
              {selectedProject.detailedDescription && (
                <div className="mb-8">
                  <h4 className="text-xs uppercase tracking-widest text-muted font-bold mb-2">
                    Project Overview
                  </h4>
                  <p className="text-sm sm:text-base leading-relaxed text-champagne/80 font-light">
                    {selectedProject.detailedDescription}
                  </p>
                </div>
              )}

              {/* Story Sections */}
              {selectedProject.story && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 border-t border-b border-outline py-6">
                  {selectedProject.story.problem && (
                    <div>
                      <h5 className="text-xs uppercase tracking-wider text-jade font-bold mb-1">
                        Problem Statement
                      </h5>
                      <p className="text-xs sm:text-sm text-muted">
                        {selectedProject.story.problem}
                      </p>
                    </div>
                  )}
                  {selectedProject.story.solution && (
                    <div>
                      <h5 className="text-xs uppercase tracking-wider text-jade font-bold mb-1">
                        Solution &amp; Approach
                      </h5>
                      <p className="text-xs sm:text-sm text-muted">
                        {selectedProject.story.solution}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Links */}
              <div className="flex flex-wrap gap-4 pt-4">
                {selectedProject.links?.github && (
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
                    <a
                      href={selectedProject.links.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-champagne font-medium text-xs sm:text-sm uppercase tracking-wider hover:bg-surface-high transition-colors"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                      </svg>
                      GitHub Repository
                    </a>
                  </BorderGlow>
                )}
                {selectedProject.links?.live && (
                  <BorderGlow
                    inline
                    backgroundColor="#7FD1AE"
                    borderRadius={9999}
                    edgeSensitivity={15}
                    glowColor="154 60 65"
                    glowRadius={22}
                    glowIntensity={1.2}
                    colors={['#7FD1AE', '#065f46', '#34d399']}
                    fillOpacity={0.3}
                  >
                    <a
                      href={selectedProject.links.live}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-jade text-ink font-medium text-xs sm:text-sm uppercase tracking-wider hover:bg-jade/80 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" /> View Live Project
                    </a>
                  </BorderGlow>
                )}
              </div>
                </div>
              </BorderGlow>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};
