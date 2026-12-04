// Small primitives of the ZBC look: input, gold / outline button, error line, panel tile, spinner.
import React from 'react';

const INPUT = 'min-h-12 w-full rounded border border-line bg-panel px-3 text-base text-ink-20 placeholder:text-ink-60 focus:outline-none focus:border-gold';

type TextChange = { onChangeText?: (v: string) => void };

export function ZbcInput({ className = '', onChangeText, onChange, ...props }: React.InputHTMLAttributes<HTMLInputElement> & TextChange) {
  return <input autoCapitalize="none" {...props} onChange={(e) => { onChange?.(e); onChangeText?.(e.target.value); }} className={`${INPUT} ${className}`} />;
}

export function ZbcTextarea({ className = '', onChangeText, onChange, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & TextChange) {
  return <textarea rows={3} {...props} onChange={(e) => { onChange?.(e); onChangeText?.(e.target.value); }} className={`${INPUT} py-3 ${className}`} />;
}

export function Spinner({ color = '#C5A15B', size = 22, className = '' }: { color?: string; size?: number; className?: string }) {
  return <span role="status" aria-label="Betöltés" className={`inline-block animate-spin rounded-full border-2 border-solid border-t-transparent ${className}`} style={{ width: size, height: size, borderColor: color, borderTopColor: 'transparent' }} />;
}

export function ZbcButton({ title, onPress, loading, disabled, variant = 'gold', className = '', type = 'button' }: { title: string; onPress?: () => void; loading?: boolean; disabled?: boolean; variant?: 'gold' | 'outline'; className?: string; type?: 'button' | 'submit' }) {
  const outline = variant === 'outline';
  return (
    <button type={type} onClick={onPress} disabled={loading || disabled}
      className={`flex min-h-11 items-center justify-center rounded border border-gold-dark px-5 text-base font-semibold tracking-wide transition-opacity hover:opacity-90 active:opacity-80 disabled:opacity-60 ${outline ? 'bg-navy text-gold-dark' : 'bg-gold text-ink-black'} ${className}`}>
      {loading ? <Spinner color={outline ? '#A67F2E' : '#1A1A1A'} size={20} /> : title}
    </button>
  );
}

export function ErrorText({ children }: { children?: string | null }) {
  if (!children) return null;
  return <p role="alert" className="t-body my-1 text-center !text-danger">{children}</p>;
}

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="t-body mb-1 block">{children}</label>;
}

export function Tile({ children, onPress, className = '' }: { children: React.ReactNode; onPress?: () => void; className?: string }) {
  const cls = `flex flex-col items-center gap-2 rounded-card border border-line bg-panel p-4 ${className}`;
  return onPress ? <button type="button" onClick={onPress} className={`${cls} active:opacity-90`}>{children}</button> : <div className={cls}>{children}</div>;
}

export function Divider() {
  return <div className="mx-5 h-px bg-ink-60/50 opacity-70" />;
}

/** Hidden file input behind any button: `pick()` opens the system image picker and resolves with the chosen file. */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
