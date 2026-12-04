// Közösség tab = the Kapcsolatkereső (directory search + connection requests), without the service page's cover and gate.
import { AppHeader } from '@/components/AppHeader';
import { ConnectionFinder } from '@/components/ConnectionFinder';
import { DETAILS } from '@/lib/catalogDetails';

export default function Community() {
  return (
    <div className="flex min-h-full flex-col bg-navy">
      <AppHeader title="Közösség" />
      <div className="flex flex-col gap-3.5 p-4 pb-10">
        <div className="flex flex-col gap-1">
          <h2 className="t-title font-bold">Kapcsolatkereső</h2>
          <p className="t-label">{DETAILS.kapcsolatkereso}</p>
        </div>
        <ConnectionFinder />
      </div>
    </div>
  );
}
