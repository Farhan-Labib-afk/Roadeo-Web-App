import { cn } from "./utils";

type ToggleSwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  className?: string;
};

export function ToggleSwitch({
  checked,
  onCheckedChange,
  ariaLabel,
  className,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-[2px] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D85C2F]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
        checked
          ? "justify-end border-[#D85C2F]/40 bg-[#D85C2F] shadow-[0_10px_24px_rgba(216,92,47,0.2)]"
          : "justify-start border-[#2C2F33]/12 bg-[#2C2F33]/18 hover:border-[#2C2F33]/24",
        className,
      )}
    >
      <span className="pointer-events-none block h-[21px] w-[21px] rounded-full bg-white shadow-[0_2px_8px_rgba(18,20,23,0.16)] transition-transform duration-200" />
    </button>
  );
}
