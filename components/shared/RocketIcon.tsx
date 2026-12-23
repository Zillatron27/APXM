/** rPrun's ship marker, drawn to match APXM. Filled or outlined. */
export function RocketIcon({ size = 18, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2c3 2.5 4 6 4 10v5H8v-5c0-4 1-7.5 4-10z" />
      <path d="M8 12l-3 3v4h3" />
      <path d="M16 12l3 3v4h-3" />
      <circle cx="12" cy="9" r="1.5" />
      <path d="M10 20v2M14 20v2" />
    </svg>
  );
}
