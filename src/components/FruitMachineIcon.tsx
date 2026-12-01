import React from 'react';

/** Compact front view of the approved pub fruit machine: no lever, no spin arrows. */
export const FruitMachineIcon: React.FC<React.SVGProps<SVGSVGElement>> = ({ className, ...props }) => (
  <svg
    viewBox="0 0 64 64"
    className={className}
    aria-hidden="true"
    focusable="false"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <path d="M12 8.5A5.5 5.5 0 0 1 17.5 3h29A5.5 5.5 0 0 1 52 8.5V57a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V8.5Z" fill="currentColor" />
    <path d="M17 10h30v8H17z" fill="#D2A85E" opacity=".92" />
    <path d="M19 12.5h26v3H19z" fill="#FFF4D7" opacity=".9" />
    <rect x="16.5" y="21" width="31" height="21" rx="4" fill="#14251F" stroke="#D2A85E" strokeWidth="2" />
    <g fill="#FFF4D7">
      <rect x="19" y="24" width="7.5" height="15" rx="2" />
      <rect x="28.25" y="24" width="7.5" height="15" rx="2" />
      <rect x="37.5" y="24" width="7.5" height="15" rx="2" />
    </g>
    <path d="M17.5 31.5h29" stroke="#D2A85E" strokeWidth="1.7" />
    <g fill="#C94A35">
      <circle cx="22.75" cy="31.5" r="2.2" />
      <circle cx="32" cy="31.5" r="2.2" />
      <circle cx="41.25" cy="31.5" r="2.2" />
    </g>
    <rect x="17" y="46" width="30" height="10" rx="3" fill="#0D2B22" stroke="#D2A85E" strokeWidth="1.4" />
    <circle cx="23" cy="51" r="2.4" fill="#FFF4D7" />
    <circle cx="32" cy="51" r="2.4" fill="#D2A85E" />
    <circle cx="41" cy="51" r="2.4" fill="#C94A35" />
  </svg>
);
