/** Hangs over the top right corner of the logo. */
export function SantaHat() {
  return (
    <svg
      viewBox="0 0 28 22"
      className="absolute -top-2.5 -right-1.5 h-5 w-6.5 rotate-12"
    >
      <path
        d="M4 16C5 7 11 1.5 17 2.500c4 .7 6 4 6.5 8.500L20 9.5 21 16z"
        fill="#d63a3a"
      />
      <path d="M12 16c.5-5 3-8.5 8-6.500L21 16z" fill="#b32c2f" />
      <rect x="2" y="14.5" width="21" height="5.5" rx="2.75" fill="#fff" />
      <circle cx="23.5" cy="12" r="3" fill="#fff" />
    </svg>
  );
}
