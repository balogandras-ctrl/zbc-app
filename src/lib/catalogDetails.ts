// Longer presentation of each service and module for the working and info pages (the tile keeps the approved
// one-liner from catalog.ts). shortcut: drafted from the tile texts and the club's known programs, not yet approved
// by the club; replace sentence by sentence when the official copy arrives.
import type { ModuleId, ServiceId } from './catalog';

export const DETAILS: Record<ServiceId | ModuleId, string> = {
  kapcsolatkereso: 'A klub tagjai között kereshetsz név vagy cég alapján, és kapcsolódási kérést küldhetsz annak, akivel szívesen dolgoznál együtt. Ha a másik fél elfogadja, a névjegyeitek kölcsönösen bekerülnek egymás gyűjteményébe, és onnantól látjátok egymás elérhetőségeit. A kérés elküldéséhez és elfogadásához teljesen kitöltött névjegy kell.',
  kedvezmenyek: 'A ZBC partnerei kizárólag a klubtagoknak kínálnak kedvezményeket: szolgáltatások, termékek és rendezvények, amelyekhez tagsági áron férsz hozzá. A listát folyamatosan bővítjük a tagok ajánlásai alapján, és te is felajánlhatod a saját vállalkozásod kedvezményét a közösségnek.',
  'podcast-studio': 'Professzionális hang- és videófelvételre alkalmas stúdió, amelyet klubtagként kedvezményes óradíjjal foglalhatsz. Ideális podcast-epizódokhoz, interjúkhoz és céges videókhoz; a felvételhez technikai segítséget is kérhetsz.',
  targyalo: 'Ha nincs saját irodád, vagy egy semleges, reprezentatív helyszínre van szükséged, foglalj tárgyalót tagsági kedvezménnyel. A termek fel vannak szerelve kivetítővel és gyors internettel, és a foglalás néhány kattintás.',
  mszl: 'A Megbízható Szakemberek Listája a klubtagok által ajánlott és visszaigazolt szakemberek gyűjteménye: könyvelőtől ügyvéden át marketingesig. Innen találsz olyan partnert, akivel már dolgozott valaki a közösségből, és te is ajánlhatsz bevált szakembereket.',
  matcha: 'A Matcha a ZBC kapcsolatépítő programja: rendszeres, kis létszámú találkozók, ahol célzottan olyan tagokkal ülsz egy asztalhoz, akikkel üzleti szinergia lehet. A program önálló előfizetéssel vehető igénybe, és jogosultságot ad a Matcha-eseményekre való jelentkezésre.',
  mentorprogram: 'A Mentorprogram tapasztalt vállalkozókat és fejlődni vágyó tagokat köt össze egy strukturált, több hónapos folyamatban. Jelentkezhetsz mentornak, ha szívesen adnád át a tudásod, vagy mentoráltnak, ha egy konkrét üzleti kihívásban keresel támogatást.',
  tudastar: 'Vállalkozóknak szóló tananyagok, felvett előadások és sablonok egy helyen: pénzügyek, értékesítés, vezetés és jogi alapok. A tartalmakat a klub szakértő tagjai készítik, és folyamatosan bővülnek az új eseményekkel.',
  'sos-help': 'Váratlan üzleti helyzetben, például egy sürgős jogi, pénzügyi vagy kommunikációs kérdésnél, az SOS HELP gyors kapcsolatot ad a közösség szakértőihez. Rövid egyeztetés után a megfelelő tag vagy partner jelentkezik, hogy segítsen a következő lépésben.',
  alapcsomag: 'Az Alapcsomag a ZBC-tagság alapja: digitális névjegy, QR-alapú névjegycsere, a közösségi események és a klub alapszolgáltatásai. Minden további modul erre épül, és innen indul a tagok útja a klubban.',
  grow: 'A GROW modul azoknak szól, akik növekedési szakaszban vannak: skálázás, új piacok, értékesítési csatornák és csapatépítés. Workshopok, esettanulmányok és a hasonló helyzetben lévő tagok tapasztalatcseréje segít a következő szint elérésében.',
  focus: 'A FOCUS modul a vezető személyes hatékonyságáról szól: prioritások, időgazdálkodás, döntéshozatal és a figyelem megtartása a lényegesen. Rövid, gyakorlatias foglalkozások és egymást támogató kiscsoportok.',
  balance: 'A BALANCE modul a teljesítmény és a jóllét egyensúlyát keresi: stresszkezelés, energia, egészség és a munka-magánélet határai. A cél, hogy a vállalkozás hosszú távon is fenntartható tempóban működjön.',
  base: 'A BASE modul az erős üzleti alapokra épít: tudatos stratégia, tiszta pénzügyek, működő folyamatok és a vállalkozás jogi, adminisztratív rendje. Különösen hasznos az első évek után, amikor a növekedés rendszert kíván.',
  flow: 'A FLOW a klub kötetlen, szabadidős oldala: közös túrák, sport, kulturális és gasztronómiai programok ZBC-tagokkal. Itt a kapcsolatok tárgyalóasztal nélkül, élmények közben mélyülnek.',
  men: 'A MEN modul a férfi vezetők zárt közössége: őszinte beszélgetések a vezetés, a felelősség és a magánélet kérdéseiről, bizalmi körben, rendszeres találkozókkal.',
  women: 'A WOMEN modul a női vezetők és vállalkozók közössége: tapasztalatcsere, egymás támogatása és közös programok, ahol a vezetői szerep női oldala kap teret.',
  adventures: 'Az ADVENTURES modul ötletgazdákat, befektetőket és kivitelezőket hoz össze: itt mutathatod be a projektedet, kereshetsz hozzá tőkét vagy megvalósító partnert, és te is beszállhatsz mások vállalkozásába.',
};
