import React from 'react';
import { BorderGlow } from './BorderGlow';

interface LiveProjectButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  href?: string;
  className?: string;
}

export const LiveProjectButton: React.FC<LiveProjectButtonProps> = ({ href, className = '', ...props }) => {
  const combinedClasses = `inline-flex items-center justify-center rounded-full border border-champagne/40 text-champagne font-medium uppercase tracking-widest text-xs sm:text-sm px-6 py-2.5 hover:border-jade hover:text-jade hover:bg-jade/10 transition-colors cursor-pointer ${className}`;

  const wrapWithGlow = (node: React.ReactNode) => (
    <BorderGlow
      inline
      backgroundColor="#5A1428"
      borderRadius={9999}
      edgeSensitivity={15}
      glowColor="154 60 65"
      glowRadius={22}
      glowIntensity={1.15}
      colors={['#7FD1AE', '#065f46', '#34d399']}
      fillOpacity={0.35}
    >
      {node}
    </BorderGlow>
  );

  if (href) {
    return wrapWithGlow(
      <a href={href} className={combinedClasses} target="_blank" rel="noopener noreferrer">
        Live Project
      </a>
    );
  }

  return wrapWithGlow(
    <button className={combinedClasses} {...props}>
      Live Project
    </button>
  );
};
