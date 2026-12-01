import React from 'react';

export function SignalFlowSVG({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 760 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Illustrated flow: sense signals, decide delivery, send message, track delivery"
      role="img"
    >
      {/* Background gradient */}
      <defs>
        <linearGradient id="pathGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#14b8a6" />
        </linearGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Flowing signal path */}
      <path
        d="M 60 110 C 100 60, 180 160, 240 110 C 300 60, 380 170, 440 110 C 500 50, 560 150, 620 110"
        stroke="url(#pathGrad)"
        strokeWidth="3"
        strokeDasharray="8 4"
        fill="none"
        filter="url(#glow)"
      />

      {/* Nodes */}
      {/* Sense */}
      <circle cx="60" cy="110" r="34" fill="#f0fdfa" stroke="#99f6e4" strokeWidth="2" />
      <circle cx="60" cy="110" r="22" fill="#ccfbf1" />
      <circle cx="60" cy="110" r="8" fill="#14b8a6" />
      {/* Decide */}
      <circle cx="240" cy="110" r="34" fill="#f0f9ff" stroke="#7dd3fc" strokeWidth="2" />
      <circle cx="240" cy="110" r="22" fill="#bae6fd" />
      <circle cx="240" cy="110" r="8" fill="#0ea5e9" />
      {/* Deliver */}
      <circle cx="440" cy="110" r="34" fill="#fff7ed" stroke="#fed7aa" strokeWidth="2" />
      <circle cx="440" cy="110" r="22" fill="#fed7aa" />
      <circle cx="440" cy="110" r="8" fill="#f97316" />
      {/* Track */}
      <circle cx="620" cy="110" r="34" fill="#fdf4ff" stroke="#e9d5ff" strokeWidth="2" />
      <circle cx="620" cy="110" r="22" fill="#f3e8ff" />
      <circle cx="620" cy="110" r="8" fill="#a855f7" />

      {/* Labels */}
      <text x="60" y="158" textAnchor="middle" fontFamily="'Space Grotesk', sans-serif" fontSize="12" fontWeight="600" fill="#0f766e">Sense</text>
      <text x="240" y="158" textAnchor="middle" fontFamily="'Space Grotesk', sans-serif" fontSize="12" fontWeight="600" fill="#0369a1">Decide</text>
      <text x="440" y="158" textAnchor="middle" fontFamily="'Space Grotesk', sans-serif" fontSize="12" fontWeight="600" fill="#c2410c">Deliver</text>
      <text x="620" y="158" textAnchor="middle" fontFamily="'Space Grotesk', sans-serif" fontSize="12" fontWeight="600" fill="#7c3aed">Track</text>

      {/* Sub labels */}
      <text x="60" y="172" textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontSize="10" fill="#64748b">Context signals</text>
      <text x="240" y="172" textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontSize="10" fill="#64748b">Adaptive rules</text>
      <text x="440" y="172" textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontSize="10" fill="#64748b">Best channel</text>
      <text x="620" y="172" textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontSize="10" fill="#64748b">Lifecycle status</text>

      {/* Connecting arrows */}
      <path d="M94 110 L196 110" stroke="#cbd5e1" strokeWidth="1.5" markerEnd="url(#arr)" />
      <path d="M274 110 L396 110" stroke="#cbd5e1" strokeWidth="1.5" markerEnd="url(#arr)" />
      <path d="M474 110 L576 110" stroke="#cbd5e1" strokeWidth="1.5" markerEnd="url(#arr)" />
      <defs>
        <marker id="arr" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
          <path d="M0,0 L0,6 L6,3 z" fill="#94a3b8" />
        </marker>
      </defs>

      {/* Animated signal dots */}
      <circle r="4" fill="#14b8a6" opacity="0.9">
        <animateMotion
          dur="3s"
          repeatCount="indefinite"
          path="M 60 110 C 100 60, 180 160, 240 110 C 300 60, 380 170, 440 110 C 500 50, 560 150, 620 110"
        />
      </circle>
      <circle r="3" fill="#38bdf8" opacity="0.7">
        <animateMotion
          dur="3s"
          repeatCount="indefinite"
          begin="-1s"
          path="M 60 110 C 100 60, 180 160, 240 110 C 300 60, 380 170, 440 110 C 500 50, 560 150, 620 110"
        />
      </circle>
    </svg>
  );
}
