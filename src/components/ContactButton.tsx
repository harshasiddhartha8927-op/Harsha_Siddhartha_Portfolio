import React from 'react';
import { Link } from 'react-router-dom';
import { BorderGlow } from './BorderGlow';
import { useContactTransition } from './ContactTransition';

interface ContactButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  href?: string;
  className?: string;
}

export const ContactButton: React.FC<ContactButtonProps> = ({ href, className = '', ...props }) => {
  const openContact = useContactTransition();
  const combinedClasses = `button-primary inline-flex items-center justify-center rounded-full uppercase tracking-widest text-xs sm:text-sm md:text-base px-8 py-3 sm:px-10 sm:py-3.5 md:px-12 md:py-4 cursor-pointer ${className}`;

  const wrapWithGlow = (node: React.ReactNode) => (
    <BorderGlow
      inline
      backgroundColor="#7FD1AE"
      borderRadius={9999}
      edgeSensitivity={15}
      glowColor="154 60 65"
      glowRadius={26}
      glowIntensity={1.2}
      colors={['#7FD1AE', '#065f46', '#34d399']}
      fillOpacity={0.3}
    >
      {node}
    </BorderGlow>
  );

  if (href) {
    if (href.startsWith('/')) {
      return wrapWithGlow(
        <Link to={href} className={combinedClasses} onClick={href === '/contact' ? openContact : undefined}>
          Contact Me
        </Link>
      );
    }
    return wrapWithGlow(
      <a href={href} className={combinedClasses}>
        Contact Me
      </a>
    );
  }

  return wrapWithGlow(
    <button className={combinedClasses} {...props}>
      Contact Me
    </button>
  );
};
