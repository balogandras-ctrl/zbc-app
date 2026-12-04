// In-app QR scanner: reads a partner's https://<domain>/q/<token> code with the browser camera and opens the
// exchange page directly (no round-trip through the phone's camera app).
import { Scanner, type IDetectedBarcode, type IScannerError } from '@yudiel/react-qr-scanner';
import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Screen, useGoBack } from '@/components/Screen';
import { ErrorText, ZbcButton } from '@/components/ui';

/** Accepts the full link, the bare path, or a bare token. */
export function tokenFromScan(data: string): string | null {
  const s = data.trim();
  const m = s.match(/\/q\/([A-Za-z0-9_-]{20,100})(?:[?#].*)?$/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{40,100}$/.test(s)) return s;
  return null;
}

// module constants: the scanner compares these props by identity (the back camera is its default)
const FORMATS: React.ComponentProps<typeof Scanner>['formats'] = ['qr_code'];
const COMPONENTS = { finder: false };   // our own gold frame instead of the library's
const STYLES = { container: { position: 'absolute', inset: 0, aspectRatio: 'auto' } as const };

export default function ScanScreen() {
  const navigate = useNavigate();
  const goBack = useGoBack('/');
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);   // camera missing, refused or not allowed on this origin
  const [attempt, setAttempt] = useState(0);       // remounts the scanner, which asks for the camera again
  const handled = useRef(false);

  const onScan = (codes: IDetectedBarcode[]) => {
    if (handled.current || !codes.length) return;
    const token = tokenFromScan(codes[0].rawValue);
    if (!token) { setError('Ez nem ZBC névjegy QR-kód.'); return; }
    handled.current = true;
    navigate(`/q/${token}`, { replace: true });
  };
  // 'aborted' is the camera start being cancelled by an unmount, not a refusal
  const onError = (e: IScannerError) => { if (e.kind !== 'aborted') setBlocked(true); };

  if (blocked) {
    return (
      <Screen title="QR beolvasása" fallback="/">
        <p className="t-body">A beolvasáshoz a ZBC-nek hozzá kell férnie a kamerához. A képet nem tároljuk, csak a QR-kódot olvassuk ki.</p>
        <ZbcButton title="Kamera engedélyezése" onPress={() => { setBlocked(false); setAttempt((n) => n + 1); }} />
        <ZbcButton title="Vissza" variant="outline" onPress={goBack} />
      </Screen>
    );
  }

  return (
    <Screen title="QR beolvasása" fallback="/" scroll={false} className="!gap-0 !p-0">
      <div className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden bg-black">
        <Scanner key={attempt} onScan={onScan} onError={onError} formats={FORMATS} sound={false} components={COMPONENTS} styles={STYLES} />
        <div className="pointer-events-none relative z-10 h-60 w-60 rounded-3xl border-[3px] border-gold" />
      </div>
      <div className="flex flex-col gap-2.5 p-4">
        <p className="t-body text-center">Irányítsd a kamerát a klubtag QR-kódjára.</p>
        <ErrorText>{error}</ErrorText>
        {!!error && <ZbcButton title="Újra" variant="outline" onPress={() => { setError(null); handled.current = false; }} />}
      </div>
    </Screen>
  );
}
