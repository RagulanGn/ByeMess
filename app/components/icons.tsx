type P = { className?: string };

const base = 'shrink-0';

export function FolderIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M1.75 4.25c0-.69.56-1.25 1.25-1.25h2.4c.36 0 .7.15.94.42l.72.79c.24.26.58.42.94.42h4.25c.69 0 1.25.56 1.25 1.25v5.87c0 .69-.56 1.25-1.25 1.25H3c-.69 0-1.25-.56-1.25-1.25V4.25Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FileIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M4 2.25h4.3l3.7 3.7v7.8c0 .55-.45 1-1 1H4c-.55 0-1-.45-1-1V3.25c0-.55.45-1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M8.25 2.5V6h3.4" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M3.5 8.4l3 3 6-6.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M8 1.9l4.6 1.7v4.1c0 3-1.9 5.2-4.6 6.3-2.7-1.1-4.6-3.3-4.6-6.3V3.6L8 1.9Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M8 6v2.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="8" cy="10.7" r=".7" fill="currentColor" />
    </svg>
  );
}

export function CopyIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <rect x="5.6" y="5.6" width="7.6" height="7.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M10.4 3.6c0-.77-.63-1.4-1.4-1.4H4.2c-.77 0-1.4.63-1.4 1.4v4.8c0 .77.63 1.4 1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SearchIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <circle cx="7.2" cy="7.2" r="4.3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10.5 10.5l3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function ArrowIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M3.5 8h9M9 4.5L12.5 8 9 11.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChevronIcon({ className = '' }: P) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={`${base} ${className}`} aria-hidden>
      <path
        d="M6 4l4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
