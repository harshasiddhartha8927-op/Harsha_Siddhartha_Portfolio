interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export function BrandLogo({ className = '', alt = 'P. Harsha Siddhartha logo' }: BrandLogoProps) {
  return (
    <img
      src="/brand/portfolio-logo-transparent.png"
      alt={alt}
      width={1280}
      height={1280}
      decoding="async"
      className={`aspect-square shrink-0 object-contain ${className}`}
    />
  );
}
