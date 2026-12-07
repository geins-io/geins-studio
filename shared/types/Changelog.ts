/** One change in the order and quotation services' list shape. */
export interface ChangelogChange {
  p: string;
  c: string[];
}

export type ChangelogScalar = string | number | boolean | null;

/** A value change in the wholesale services' map shape. */
export interface ChangelogFieldChange {
  from?: ChangelogScalar;
  to?: ChangelogScalar;
}

/** A list change in the wholesale services' map shape, e.g. districts granted. */
export interface ChangelogListChange {
  added?: ChangelogScalar[];
  removed?: ChangelogScalar[];
}

/** The wholesale services' shape: property → change. */
export type ChangelogChangeMap = Record<
  string,
  ChangelogFieldChange | ChangelogListChange
>;

/** A change ready to render, whichever shape it came in. */
export interface ChangelogParsedChange {
  property: string;
  from?: string;
  to?: string;
  value?: string;
}

export interface ChangelogEntry {
  id: string | number;
  changeDate: string;
  action: string;
  entity: string;
  entityId: string;
  subEntity?: string;
  identity?: string;
  /** JSON: `ChangelogChange[]` or `ChangelogChangeMap`, depending on the service. */
  changes?: string;
  source?: string;
  correlationId?: string;
  channel?: string;
  environment?: string;
}
