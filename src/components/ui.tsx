"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { AlertTriangle, Info, X } from "lucide-react";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------ Button */

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-ink text-paper hover:bg-ink-2 active:translate-y-px dark:bg-accent dark:text-accent-ink dark:hover:bg-accent-hover",
  secondary:
    "bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2 active:translate-y-px",
  ghost: "text-ink-2 hover:text-ink hover:bg-surface-2",
  danger: "bg-surface text-signal border border-line hover:border-signal hover:bg-signal-soft",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, className, children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150",
        "disabled:pointer-events-none disabled:opacity-45",
        size === "md" ? "min-h-10 px-3.5 text-[14.5px]" : "min-h-8 px-2.5 text-[13.5px]",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon ? <span className="-ml-0.5 inline-flex shrink-0 [&>svg]:size-4" aria-hidden="true">{icon}</span> : null}
      {children}
    </button>
  );
});

/* ------------------------------------------------------------ Fields */

interface FieldShellProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode | null;
  children: ReactNode;
  trailing?: ReactNode;
  className?: string;
}

export function FieldShell({ id, label, hint, error, children, trailing, className }: FieldShellProps) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13.5px] font-medium text-ink-2">
          {label}
        </label>
        {trailing}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex gap-1.5 text-[13px] leading-snug text-signal">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] leading-snug text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  hint?: ReactNode;
  /** Validation message; shown once the field has been left or when `forceError`. */
  error?: string | null;
  trailing?: ReactNode;
  className?: string;
}

export function TextField({ label, value, onValueChange, hint, error, trailing, className, id, onBlur, ...rest }: TextFieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const [touched, setTouched] = useState(false);
  const shown = touched && value.trim() !== "" ? error : null;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={shown} trailing={trailing} className={className}>
      <input
        id={fieldId}
        className="field-input"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onBlur={(event) => {
          setTouched(true);
          onBlur?.(event);
        }}
        aria-invalid={shown ? true : undefined}
        aria-describedby={shown ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        spellCheck={false}
        {...rest}
      />
    </FieldShell>
  );
}

interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> {
  label: ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  hint?: ReactNode;
  trailing?: ReactNode;
}

export function TextAreaField({ label, value, onValueChange, hint, trailing, id, ...rest }: TextAreaFieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} trailing={trailing}>
      <textarea
        id={fieldId}
        className="field-input"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-describedby={hint ? `${fieldId}-hint` : undefined}
        {...rest}
      />
    </FieldShell>
  );
}

/* ------------------------------------------------------------ Slider */

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  format: (value: number) => string;
  disabled?: boolean;
}

export function Slider({ label, value, min, max, step = 1, onValueChange, format, disabled }: SliderProps) {
  const id = useId();
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13.5px] font-medium text-ink-2">
          {label}
        </label>
        <output htmlFor={id} className="text-[13px] tabular-nums text-ink-3">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        style={{ ["--fill" as string]: fill }}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={format(value)}
        onChange={(event) => onValueChange(Number(event.target.value))}
      />
    </div>
  );
}

/* ------------------------------------------------------------ Segmented control (radio group) */

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; icon?: ReactNode }[];
  onValueChange: (value: T) => void;
  hideLabel?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function Segmented<T extends string>({ label, value, options, onValueChange, hideLabel, size = "md", className }: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx("min-w-0", className)}>
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-[13.5px] font-medium text-ink-2"}>{label}</legend>
      <div className="inline-flex max-w-full rounded-md border border-line bg-surface-2 p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              "relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[5px] font-medium transition-colors",
              size === "md" ? "min-h-8 px-3 text-[13.5px]" : "min-h-7 px-2.5 text-[13px]",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-[var(--focus)]",
              value === option.value ? "bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)] dark:bg-[#3a3933] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]" : "text-ink-3 hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onValueChange(option.value)}
              className="sr-only"
            />
            {option.icon ? <span aria-hidden="true" className="[&>svg]:size-3.5">{option.icon}</span> : null}
            <span className="truncate">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ------------------------------------------------------------ Checkbox */

export function Checkbox({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex gap-3">
      <input
        id={id}
        type="checkbox"
        className="check mt-0.5"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onCheckedChange(event.target.checked)}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="text-[14.5px] font-medium text-ink">
          {label}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="mt-0.5 text-[13px] leading-snug text-ink-3">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Notice */

export function Notice({ tone = "info", children, className }: { tone?: "info" | "caution" | "error"; children: ReactNode; className?: string }) {
  const styles = {
    info: "border-line bg-surface-2 text-ink-2",
    caution: "border-caution/35 bg-caution-soft text-ink",
    error: "border-signal/40 bg-signal-soft text-ink",
  }[tone];
  const Icon = tone === "info" ? Info : AlertTriangle;
  const iconColor = tone === "info" ? "text-ink-3" : tone === "caution" ? "text-caution" : "text-signal";
  return (
    <div className={cx("flex gap-2.5 rounded-md border px-3 py-2.5 text-[13.5px] leading-snug", styles, className)}>
      <Icon className={cx("mt-0.5 size-4 shrink-0", iconColor)} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------ Section heading */

export function SectionHeading({ title, intro, id }: { title: string; intro?: ReactNode; id?: string }) {
  return (
    <div className="mb-5">
      <h2 id={id} className="font-display text-[28px] leading-none tracking-[-0.01em] text-ink">
        {title}
      </h2>
      {intro ? <p className="mt-2 text-[14px] leading-relaxed text-ink-3">{intro}</p> : null}
    </div>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 border-t border-line pt-4">
      <legend className="eyebrow float-left mb-3 w-full">{title}</legend>
      <div className="clear-both grid gap-4">{children}</div>
    </fieldset>
  );
}

/* ------------------------------------------------------------ Dialog (native <dialog>) */

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export function Dialog({ open, onClose, title, closeLabel, children, footer, wide }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cx(
        "m-auto max-h-[min(92dvh,860px)] w-[calc(100vw-24px)] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-sheet",
        wide ? "max-w-[760px]" : "max-w-[520px]",
      )}
    >
      {open ? (
        <div className="flex max-h-[min(92dvh,860px)] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
            <h2 id={titleId} className="font-display text-[24px] leading-tight">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-9 items-center justify-center rounded-md text-ink-3 hover:bg-surface-2 hover:text-ink"
              aria-label={closeLabel}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

/* ------------------------------------------------------------ Tabs */

interface TabsProps<T extends string> {
  label: string;
  value: T;
  tabs: readonly { value: T; label: string; icon?: ReactNode }[];
  onValueChange: (value: T) => void;
  idPrefix: string;
}

export function Tabs<T extends string>({ label, value, tabs, onValueChange, idPrefix }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.value === value);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    const tab = tabs[next];
    if (tab) {
      onValueChange(tab.value);
      refs.current[next]?.focus();
    }
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto" onKeyDown={onKeyDown}>
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            role="tab"
            type="button"
            id={`${idPrefix}-tab-${tab.value}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${tab.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(tab.value)}
            className={cx(
              "relative inline-flex min-h-11 shrink-0 items-center gap-2 px-2.5 text-[14.5px] sm:px-3 font-medium transition-colors",
              "after:absolute after:inset-x-2.5 after:bottom-0 sm:after:inset-x-3 after:h-0.5 after:rounded-full after:transition-colors",
              selected ? "text-ink after:bg-accent" : "text-ink-3 after:bg-transparent hover:text-ink",
            )}
          >
            {tab.icon ? <span aria-hidden="true" className="max-[399px]:hidden [&>svg]:size-4">{tab.icon}</span> : null}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export { cx };
