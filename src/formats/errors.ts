/**
 * Why a file could not be opened (T75): a kind the UI turns into a Czech message with advice. Parsers throw plain
 * errors; `loadWorldFile` wraps them into `LoadError`. No DOM, tested in Node.
 */

export type LoadErrorKind = 'empty' | 'hota-revision' | 'wog-map' | 'campaign' | 'fh2-version' | 'unknown-format' | 'corrupt';

export class LoadError extends Error {
  readonly kind: LoadErrorKind;
  readonly fileName: string;
  readonly detail?: string;
  constructor(kind: LoadErrorKind, fileName: string, detail?: string) {
    super(`${fileName}: ${explainLoadError(kind).title}${detail ? ` (${detail})` : ''}`);
    this.kind = kind;
    this.fileName = fileName;
    this.detail = detail;
  }
}

export interface Explanation {
  title: string;
  advice: string;
}

const EXPLAIN: Record<LoadErrorKind, Explanation> = {
  empty: { title: 'soubor je prázdný', advice: 'Vyber save znovu — možná se nedokopíroval celý.' },
  'hota-revision': {
    title: 'mapa je z novější verze Horn of the Abyss, než umíme',
    advice: 'Mapy HotA do verze 1.8 (revize formátu ≤ 10) se načtou. Ulož mapu v editoru starší verze HotA, nebo otevři save z ní.',
  },
  'wog-map': { title: 'mapy In the Wake of Gods neumíme', advice: 'Zkus mapu z Complete / SoD.' },
  campaign: {
    title: 'kampaně (.h3c) zatím neumíme',
    advice: 'Otevři save z kampaně (.CGM) — ten jde.',
  },
  'fh2-version': {
    title: 'save je z jiné verze fheroes2, než umíme přečíst',
    advice: 'Ověřený je formát savů fheroes2 1.1.14 (10032). Otevři mapu hry (.mp2 / .mx2) nebo ulož hru v této verzi fheroes2.',
  },
  'unknown-format': {
    title: 'tohle není save ani mapa Heroes III nebo II',
    advice: 'Podporované soubory: HoMM3 savy .GM1–.GM8, .CGM (i z HotA) a mapy .h3m (Restoration of Erathia, Armageddon’s Blade, Shadow of Death, Horn of the Abyss); HoMM2 mapy .mp2 / .mx2, savy původní hry .GM1 / .GX1 a fheroes2 .sav. Savy najdeš ve složce Games (HoMM2: GAMES) instalace.',
  },
  corrupt: {
    title: 'soubor je poškozený nebo má neznámou variantu formátu',
    advice: 'Zkus jiný save nebo mapu. Když se to opakuje, pošli soubor autorovi (save neobsahuje nic osobního).',
  },
};

export function explainLoadError(kind: LoadErrorKind): Explanation {
  return EXPLAIN[kind];
}

/** Message and advice for any error from loading a world file. */
export function describeLoadError(err: unknown, fileName = 'soubor'): Explanation & { fileName: string } {
  if (err instanceof LoadError) return { ...explainLoadError(err.kind), fileName: err.fileName };
  return { ...explainLoadError('corrupt'), fileName };
}
