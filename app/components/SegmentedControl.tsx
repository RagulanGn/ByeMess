'use client';

import { motion } from 'motion/react';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <div
      role="tablist"
      className="inline-flex items-center gap-1 rounded-full border border-line bg-card p-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-full px-4 py-1.5 text-[13px] transition-colors ${
              active ? 'text-ink' : 'text-ink-soft hover:text-ink-mid'
            }`}
          >
            {active && (
              <motion.span
                layoutId="segmented-pill"
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                className="absolute inset-0 rounded-full bg-shell shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {active && <span className="size-1.5 rounded-full bg-amber" />}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
