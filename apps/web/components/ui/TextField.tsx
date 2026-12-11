'use client';

import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';
import { Select, type SelectProps } from './Select';

/* Paper fill + fixed dark ink — do not use text-primary (Glass page ground is light-on-dusk). */
export const FORM_FIELD_CLASS =
  'w-full rounded-lg border border-sidebar/15 bg-white px-3 py-2.5 text-sm text-[rgb(22_12_40)] shadow-sm outline-none transition placeholder:text-[rgb(58_40_82)]/75 focus:border-sidebar/40 focus:ring-2 focus:ring-sidebar/10 [color-scheme:light]';

export const FORM_LABEL_CLASS =
  'block text-xs font-display font-semibold uppercase tracking-[0.12em] text-muted';

type FieldVariant = 'hud' | 'form' | 'unstyled';

function fieldClass(variant: FieldVariant, extra = '') {
  if (variant === 'unstyled') return extra;
  const base = variant === 'hud' ? 'hud-input' : FORM_FIELD_CLASS;
  return extra ? `${base} ${extra}` : base;
}

function FieldWrap({
  id,
  label,
  help,
  variant,
  children,
}: {
  id?: string;
  label?: ReactNode;
  help?: ReactNode;
  variant: FieldVariant;
  children: ReactNode;
}) {
  if (!label && !help) return children;
  const labelClass = variant === 'hud' ? 'hud-label' : FORM_LABEL_CLASS;
  return (
    <label className="block w-full" htmlFor={id}>
      {label ? <span className={labelClass}>{label}</span> : null}
      <span className={label ? 'mt-1.5 block' : undefined}>{children}</span>
      {help ? <p className="field-help mt-1.5">{help}</p> : null}
    </label>
  );
}

function EyeIcon({ slashed }: { slashed?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {slashed ? <path d="M3 3l18 18" /> : null}
    </svg>
  );
}

export function TextField({
  label,
  help,
  variant = 'form',
  className = '',
  id,
  type,
  ref,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  help?: ReactNode;
  variant?: FieldVariant;
  ref?: Ref<HTMLInputElement>;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const isPassword = type === 'password';
  const [passwordVisible, setPasswordVisible] = useState(false);
  const inputType = isPassword ? (passwordVisible ? 'text' : 'password') : type;

  const input = (
    <input
      ref={ref}
      id={fieldId}
      type={inputType}
      className={fieldClass(variant, cn(isPassword && 'pr-11', className))}
      {...props}
    />
  );

  return (
    <FieldWrap id={fieldId} label={label} help={help} variant={variant}>
      {isPassword ? (
        <span className="relative block">
          {input}
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar/25"
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            aria-pressed={passwordVisible}
            aria-controls={fieldId}
            onClick={() => setPasswordVisible((v) => !v)}
          >
            <EyeIcon slashed={passwordVisible} />
          </button>
        </span>
      ) : (
        input
      )}
    </FieldWrap>
  );
}

export function TextAreaField({
  label,
  help,
  className = '',
  id,
  ref,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: ReactNode;
  help?: ReactNode;
  ref?: Ref<HTMLTextAreaElement>;
}) {
  return (
    <FieldWrap id={id} label={label} help={help} variant="form">
      <textarea ref={ref} id={id} className={fieldClass('form', className)} {...props} />
    </FieldWrap>
  );
}

export function SelectField<T extends string>({
  label,
  help,
  id,
  ...props
}: SelectProps<T> & {
  label?: ReactNode;
  help?: ReactNode;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <FieldWrap id={fieldId} label={label} help={help} variant="form">
      <Select id={fieldId} {...props} />
    </FieldWrap>
  );
}

export function CheckboxField({
  label,
  className = '',
  inputClassName = '',
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label?: ReactNode;
  inputClassName?: string;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const input = (
    <input
      id={fieldId}
      type="checkbox"
      className={cn('h-4 w-4 rounded border-sidebar/25 accent-sidebar', inputClassName)}
      {...props}
    />
  );
  if (!label) return input;
  return (
    <label htmlFor={fieldId} className={cn('inline-flex cursor-pointer items-center gap-2', className)}>
      {input}
      <span>{label}</span>
    </label>
  );
}

export function RangeField({
  label,
  help,
  className = '',
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label?: ReactNode;
  help?: ReactNode;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <FieldWrap id={fieldId} label={label} help={help} variant="form">
      <input
        id={fieldId}
        type="range"
        className={cn('w-full accent-sidebar', className)}
        {...props}
      />
    </FieldWrap>
  );
}
