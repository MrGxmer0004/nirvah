import type { ReactNode } from "react";

// Simple line icons, all drawn the same way. They sit beside words, so screen readers skip them.

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[1.375rem] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const MicIcon = () => <Icon><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></Icon>;
export const CameraIcon = () => <Icon><path d="M3.5 7.5h4L9 5h6l1.5 2.5h4v12h-17z" /><circle cx="12" cy="13" r="3.5" /></Icon>;
export const StopIcon = () => <Icon><rect x="6" y="6" width="12" height="12" rx="1.5" /></Icon>;
export const ShareIcon = () => <Icon><path d="M12 15V3.5M7.5 7.5 12 3.5l4.5 4M7 11H5v9.5h14V11h-2" /></Icon>;
export const CopyIcon = () => <Icon><rect x="8.5" y="8.5" width="12" height="12" rx="1.5" /><path d="M15.5 8.5v-5h-12v12h5" /></Icon>;
export const MessageIcon = () => <Icon><path d="M4 4.5h16v12H8L4 20.5zM8 8.75h8M8 12.25h5" /></Icon>;
export const ClockIcon = () => <Icon><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.25 2" /></Icon>;
export const CalendarIcon = () => <Icon><rect x="4" y="5.5" width="16" height="15" rx="1.5" /><path d="M4 10h16M8.5 3v4.5M15.5 3v4.5" /></Icon>;
export const SearchIcon = () => <Icon><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></Icon>;
export const BellIcon = () => <Icon><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" /></Icon>;
export const TickIcon = () => <Icon><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>;
export const ArrowLeftIcon = () => <Icon><path d="M19.5 12h-15M11 5.5 4.5 12l6.5 6.5" /></Icon>;
export const ArrowRightIcon = () => <Icon><path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" /></Icon>;
export const PlayIcon = () => <Icon><path d="M7.5 4.5v15l12-7.5z" /></Icon>;
export const PauseIcon = () => <Icon><path d="M8.5 5v14M15.5 5v14" /></Icon>;
export const ShieldIcon = () => <Icon><path d="M12 3.25 5 6v5.5c0 4.25 2.9 7.75 7 9.25 4.1-1.5 7-5 7-9.25V6z" /></Icon>;
export const GlobeIcon = () => <Icon><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const MinusIcon = () => <Icon><path d="M6 12h12" /></Icon>;

/** For a step that is still running. */
export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}
