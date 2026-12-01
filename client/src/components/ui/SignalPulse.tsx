import React from 'react';

interface SignalPulseProps {
  active?: boolean;
  color?: string;
  size?: number;
}

export function SignalPulse({ active = true, color = '#14b8a6', size = 10 }: SignalPulseProps) {
  if (!active) {
    return (
      <span
        style={{ width: size, height: size, backgroundColor: '#94a3b8', borderRadius: '50%' }}
        className="inline-block"
        aria-hidden="true"
      />
    );
  }
  return (
    <span className="relative inline-flex" style={{ width: size, height: size }}>
      <span
        className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-50"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span
        className="relative inline-flex rounded-full"
        style={{ width: size, height: size, backgroundColor: color }}
        aria-hidden="true"
      />
    </span>
  );
}
