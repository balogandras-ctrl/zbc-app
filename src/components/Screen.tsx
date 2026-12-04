// Page chrome for the stack pages: optional back arrow + title, scrolling content column.
import { ArrowLeft } from '@phosphor-icons/react';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { colors } from '@/theme';

/** Back in history when there is one inside the app, otherwise to the fallback page. */
export function useGoBack(fallback = '/') {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}

export function ScreenHeader({ title, back = true, fallback = '/' }: { title: string; back?: boolean; fallback?: string }) {
  const goBack = useGoBack(fallback);
  return (
    <header className="flex items-center px-3 py-2.5">
      {back ? (
        <button type="button" onClick={goBack} aria-label="Vissza" className="flex h-10 w-10 items-center justify-center">
          <ArrowLeft size={26} color={colors.gold} />
        </button>
      ) : <div className="h-10 w-10" />}
      <h1 className="t-subtitle flex-1 truncate text-center font-semibold">{title}</h1>
      <div className="h-10 w-10" />
    </header>
  );
}

export function Screen({ children, title, back, fallback, className = '', scroll = true }: { children: React.ReactNode; title?: string; back?: boolean; fallback?: string; className?: string; scroll?: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-navy">
      {title !== undefined && <ScreenHeader title={title} back={back} fallback={fallback} />}
      <main className={`flex min-h-0 flex-1 flex-col gap-3.5 p-4 pb-10 ${scroll ? 'overflow-y-auto' : ''} ${className}`}>{children}</main>
    </div>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="t-small text-center !text-ink-50">{children}</p>;
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="t-label font-semibold uppercase tracking-wide !text-ink-40">{title}</h2>
      {children}
    </section>
  );
}
