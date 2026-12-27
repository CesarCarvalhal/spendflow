export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-[0.95rem] font-semibold tracking-tight">
      <svg aria-hidden viewBox="0 0 24 24" className="size-7">
        <rect width="24" height="24" rx="6.5" className="fill-primary" />
        <path
          d="M16.3 8.4c-1-1-2.4-1.5-4.2-1.5-2.3 0-3.9 1-3.9 2.6 0 3.7 8 1.4 8 5 0 1.7-1.7 2.6-4 2.6-1.9 0-3.4-.6-4.5-1.7"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          className="stroke-primary-foreground"
        />
      </svg>
      SpendFlow
    </span>
  );
}
