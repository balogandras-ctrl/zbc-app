// In-app yes/no dialog in the app's own style instead of window.confirm. `confirm()` resolves with the choice;
// <ConfirmHost/> (mounted once in App.tsx) renders the pending question.
import { create } from 'zustand';
import { ZbcButton } from '@/components/ui';

interface Pending { title: string; msg: string; ok: string; resolve: (yes: boolean) => void }
const useConfirm = create<{ pending: Pending | null }>(() => ({ pending: null }));

/** Asks the question; `ok` is the confirming button's label. A second question while one is open cancels the first. */
export const confirm = (title: string, msg: string, ok = 'Eltávolítás') => new Promise<boolean>((resolve) => {
  useConfirm.getState().pending?.resolve(false);
  useConfirm.setState({ pending: { title, msg, ok, resolve } });
});

export function ConfirmHost() {
  const pending = useConfirm((s) => s.pending);
  if (!pending) return null;
  const answer = (yes: boolean) => { pending.resolve(yes); useConfirm.setState({ pending: null }); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(82,82,82,0.6)] p-6" role="alertdialog" aria-modal="true" aria-label={pending.title}>
      <div className="flex w-full max-w-[420px] flex-col gap-3 rounded-lg bg-white p-6">
        <h2 className="text-center text-xl font-semibold text-ink-black">{pending.title}</h2>
        <p className="text-center text-base leading-[22px] text-ink-black">{pending.msg}</p>
        <div className="mt-2.5 flex gap-3">
          <ZbcButton title="Mégsem" variant="outline" onPress={() => answer(false)} className="flex-1" />
          <ZbcButton title={pending.ok} onPress={() => answer(true)} className="flex-1" />
        </div>
      </div>
    </div>
  );
}
