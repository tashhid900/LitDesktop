import React from 'react';
import { motion } from 'motion/react';

interface LitJointIconProps {
  className?: string;
  animated?: boolean;
}

export const LitJointIcon: React.FC<LitJointIconProps> = ({
  className = 'w-8 h-8',
  animated = true,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const circleGradId = `litCircleGrad-${uid}`;
  const emberGradId = `litEmberGlow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role="img"
      aria-label="LitDesktop lit joint inside an orange circle icon"
    >
      <defs>
        <radialGradient id={circleGradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="60%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#EA580C" />
        </radialGradient>
        <radialGradient id={emberGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#DC2626" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Orange Circle Background */}
      <circle
        cx="32"
        cy="32"
        r="30"
        fill={`url(#${circleGradId})`}
        stroke="#C2410C"
        strokeWidth="2"
      />

      {/* Rising Smoke Wisps */}
      {animated ? (
        <>
          <motion.path
            d="M46 21 C44 17, 49 14, 47 10"
            stroke="#FFF7ED"
            strokeWidth="2.2"
            strokeLinecap="round"
            animate={{
              opacity: [0.45, 0.9, 0.45],
              y: [0, -2.2, 0],
            }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M50 23 C52 19, 48 16, 51 12"
            stroke="#FFEDD5"
            strokeWidth="1.8"
            strokeLinecap="round"
            animate={{
              opacity: [0.35, 0.78, 0.35],
              y: [0, -2.6, 0],
            }}
            transition={{
              duration: 2.6,
              delay: 0.45,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        </>
      ) : (
        <>
          <path
            d="M46 21 C44 17, 49 14, 47 10"
            stroke="#FFF7ED"
            strokeOpacity="0.8"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M50 23 C52 19, 48 16, 51 12"
            stroke="#FFEDD5"
            strokeOpacity="0.6"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}

      {/* Filter Crutch Tip */}
      <polygon
        points="13,44 21,39 23.5,43.5 15,48"
        fill="#E7D8B9"
        stroke="#B49A6C"
        strokeWidth="0.9"
      />

      {/* Rolled Tapered Paper Body */}
      <polygon
        points="21,39 44,24.5 47.5,31 23.5,43.5"
        fill="#FFFBEB"
        stroke="#FDE68A"
        strokeWidth="0.9"
      />

      {/* Ash Collar */}
      <polygon points="43.5,24.5 46.5,23 49.5,29.5 47,31" fill="#475569" />

      {/* Lit Cherry Glow & Tip */}
      {animated ? (
        <motion.circle
          cx="48"
          cy="26.5"
          r="7.2"
          fill={`url(#${emberGradId})`}
          animate={{ scale: [0.9, 1.25, 0.95], opacity: [0.7, 1, 0.75] }}
          transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : (
        <circle cx="48" cy="26.5" r="7" fill={`url(#${emberGradId})`} />
      )}

      <ellipse
        cx="47.8"
        cy="26.3"
        rx="2.6"
        ry="3.3"
        transform="rotate(-28 47.8 26.3)"
        fill="#DC2626"
      />
      <circle cx="48.2" cy="26" r="1.7" fill="#FEF08A" />
    </svg>
  );
};
