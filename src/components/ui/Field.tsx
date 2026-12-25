import { forwardRef, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cx } from '../../utils/cx';

const CONTROL =
  'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 transition-colors ' +
  'focus-brand focus:border-brand-cyan disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500';

const border = (invalid?: boolean) => (invalid ? 'border-danger-600' : 'border-neutral-200');

/** Botón para mostrar u ocultar una contraseña */
export function PasswordToggle({ visible, onToggle, className }: { visible: boolean; onToggle: () => void; className?: string }) {
  const label = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
  return (
    <button type="button" onClick={onToggle} aria-label={label} title={label} className={cx('flex cursor-pointer items-center text-neutral-500 hover:text-brand-navy1', className)}>
      {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );
}

/** Con type="password" incluye el botón para mostrarla u ocultarla */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ invalid, className, ...rest }, ref) {
    const [visible, setVisible] = useState(false);
    if (rest.type === 'password') {
      return (
        <span className="relative block">
          <input ref={ref} className={cx(CONTROL, border(invalid), className, 'pr-12')} {...rest} type={visible ? 'text' : 'password'} />
          <PasswordToggle visible={visible} onToggle={() => setVisible(!visible)} className="absolute inset-y-0 right-0 px-3.5" />
        </span>
      );
    }
    return <input ref={ref} className={cx(CONTROL, border(invalid), className)} {...rest} />;
  }
);

/** Lista de opciones: el selector de la plataforma (acepta los mismos <option> que un <select>) */
export { SelectPicker as Select } from './SelectPicker';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ invalid, className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(CONTROL, border(invalid), 'resize-y', className)} {...rest} />;
  }
);

/** Campo con etiqueta, ayuda y mensaje de error */
export function Field({ label, hint, error, required, htmlFor, children }: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-neutral-700">
        {label}
        {required && <span className="ml-0.5 text-danger-600">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-danger-600" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-xs text-neutral-500">{hint}</p>
      ) : null}
    </div>
  );
}
