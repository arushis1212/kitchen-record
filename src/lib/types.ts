/**
 * How an inspection ended, in terms every city shares. It only decides colour
 * and wording on screen. The city's own result is always kept in `label`.
 */
export type Outcome = 'good' | 'caution' | 'bad' | 'closed' | 'reopened' | 'gone' | 'none';

export interface Violation {
  readonly text: string;
  readonly severe: boolean;
  readonly code?: string;
  readonly detail?: string;
  readonly tag?: string;
}

export interface Inspection {
  readonly id: string;
  /** Calendar day, YYYY-MM-DD. */
  readonly date: string;
  readonly type: string;
  readonly outcome: Outcome;
  readonly label: string;
  readonly score?: number;
  readonly violations: readonly Violation[];
}

export interface Place {
  readonly cityId: string;
  readonly id: string;
  readonly name: string;
  readonly otherNames: readonly string[];
  readonly address: string;
  /** Borough or town, for cities whose data covers several. */
  readonly area?: string;
  readonly kind?: string;
  /** Newest first. */
  readonly inspections: readonly Inspection[];
}

export interface ScoreScale {
  readonly title: string;
  readonly max?: number;
  readonly lines: readonly { readonly value: number; readonly label: string }[];
}

export interface Closure {
  readonly place: Place;
  readonly closure: Inspection;
  /** The first rated result after it, which usually means the place is open again. */
  readonly next: Inspection | null;
}

export interface Earlier {
  readonly inspections: readonly Inspection[];
  /** Why records were held back, in words for the reader. */
  readonly note?: string;
}

export interface City {
  readonly id: string;
  readonly name: string;
  readonly authority: string;
  readonly covers: string;
  readonly scoring: string;
  readonly closing: string;
  readonly sourceUrl: string;
  readonly hasViolations: boolean;
  /** Set when violations are worded as the rule, not as what went wrong. */
  readonly violationNote?: string;
  readonly scale?: ScoreScale;
  search(query: string, signal?: AbortSignal): Promise<Place[]>;
  place(id: string, signal?: AbortSignal): Promise<Place | null>;
  sameAddress(place: Place, signal?: AbortSignal): Promise<Place[]>;
  /** Older records kept in separate datasets. Null when there are none. */
  earlier: ((place: Place, signal?: AbortSignal) => Promise<Earlier>) | null;
  /** Null when the city does not publish closures. */
  recentClosures: ((count: number, signal?: AbortSignal) => Promise<Closure[]>) | null;
}

export type Row = Readonly<Record<string, string | undefined>>;
