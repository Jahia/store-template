/** The status a medal marks in a status badge. */
export const REVIEWED_STATUS = "community-reviewed";

/** A medal icon, shown before the label of a status badge of a reviewed module. */
export function ReviewedMedal({ status }: Readonly<{ status: string }>): JSX.Element | null {
  if (status !== REVIEWED_STATUS) return null;
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M5 9.4 3.8 15 8 13l4.2 2L11 9.4a5.4 5.4 0 0 1-6 0Z" />
      <circle cx="8" cy="5.5" r="4.6" fill="currentColor" />
      <path
        d="m6 5.6 1.4 1.4 2.7-2.8"
        fill="none"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
