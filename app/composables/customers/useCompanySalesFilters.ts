import type { ListFilterOption, SalesOrganization } from '#shared/types';
import {
  salesOrganizationFilterOptions,
  salesRepFilterOptions,
  unionAccountIds,
} from '#shared/utils/company-sales';
import { toItems } from '#shared/utils/sales-district';

export type CompanySalesFilterKind = 'salesRep' | 'salesOrganization';

export interface UseCompanySalesFiltersReturnType {
  /** Sales rep filter options: every rep, labelled with its organisation. */
  loadSalesRepOptions: () => Promise<ListFilterOption[]>;
  /** Sales organisation filter options: every organisation. */
  loadSalesOrganizationOptions: () => Promise<ListFilterOption[]>;
  /** The companies a rep or organisation reaches, once loaded. */
  accountIds: (
    kind: CompanySalesFilterKind,
    id: string,
  ) => ReadonlySet<string> | undefined;
  /**
   * Loads them unless cached. `false`, quietly, for an id that's no rep or
   * organisation (e.g. from the URL), and when a call failed (one global error
   * toast says why).
   */
  load: (kind: CompanySalesFilterKind, id: string) => Promise<boolean>;
  /** Forgets every loaded set, e.g. after district placements changed. */
  reset: () => void;
}

/** Rep queries in flight at once while an organisation loads. */
const REP_CONCURRENCY = 4;

/**
 * The companies list's Sales rep and Sales organisation filters: which
 * companies a rep or organisation reaches, one cached set per id. An
 * organisation reaches what its active reps reach — its own accounts query
 * leaves out the reps' own grants.
 */
export function useCompanySalesFilters(): UseCompanySalesFiltersReturnType {
  const { customerApi } = useGeinsRepository();
  const { geinsLogError } = useGeinsLog(
    'composables/useCompanySalesFilters.ts',
  );
  const { showGlobalErrorToast } = useApiErrorToast();

  // One read per list, shared by the filter's options and the id check in `load`.
  const optionReads = new Map<
    CompanySalesFilterKind,
    Promise<ListFilterOption[]>
  >();
  function options(kind: CompanySalesFilterKind): Promise<ListFilterOption[]> {
    const running = optionReads.get(kind);
    if (running) return running;
    const read =
      kind === 'salesRep'
        ? customerApi.salesRep.queryAll().then(salesRepFilterOptions)
        : customerApi.salesOrganization
            .list()
            .then((organizations) =>
              salesOrganizationFilterOptions(
                toItems<SalesOrganization>(organizations),
              ),
            );
    optionReads.set(kind, read);
    // A failed read is tried again on the next call (the filter's Retry).
    read.catch(() => optionReads.delete(kind));
    return read;
  }

  /** `undefined` when the list couldn't be read. */
  async function exists(
    kind: CompanySalesFilterKind,
    id: string,
  ): Promise<boolean | undefined> {
    try {
      return (await options(kind)).some((option) => option.value === id);
    } catch (error) {
      geinsLogError(`reading the ${kind} options failed`, error);
      return undefined;
    }
  }

  const loaded = shallowReactive(new Map<string, ReadonlySet<string>>());
  const inFlight = new Map<string, Promise<ReadonlySet<string>>>();
  // A load started before `reset()` mustn't store what it read.
  let generation = 0;

  const cacheKey = (kind: CompanySalesFilterKind, id: string) =>
    `${kind}:${id}`;

  function cached(
    kind: CompanySalesFilterKind,
    id: string,
    read: () => Promise<ReadonlySet<string>>,
  ): Promise<ReadonlySet<string>> {
    const key = cacheKey(kind, id);
    const done = loaded.get(key);
    if (done) return Promise.resolve(done);
    const running = inFlight.get(key);
    if (running) return running;
    const startedIn = generation;
    const promise = read()
      .then((set) => {
        if (startedIn === generation) loaded.set(key, set);
        return set;
      })
      .finally(() => {
        if (inFlight.get(key) === promise) inFlight.delete(key);
      });
    inFlight.set(key, promise);
    return promise;
  }

  const repAccountIds = (repId: string) =>
    cached('salesRep', repId, async () => {
      const accounts = await customerApi.salesRep.id(repId).accounts.queryAll();
      return new Set(accounts.map((account) => account._id));
    });

  const organizationAccountIds = (organizationId: string) =>
    cached('salesOrganization', organizationId, async () => {
      const reps = await customerApi.salesRep.queryAll({
        salesOrganizationIds: [organizationId],
        active: true,
      });
      const repIds = reps.map((rep) => rep._id);
      const sets: ReadonlySet<string>[] = [];
      let next = 0;
      let failed = false;
      // Stops at the first failure: the organisation's set is lost anyway, and
      // it may have hundreds of reps.
      const worker = async () => {
        while (!failed && next < repIds.length) {
          try {
            sets.push(await repAccountIds(repIds[next++]!));
          } catch (error) {
            failed = true;
            throw error;
          }
        }
      };
      await Promise.all(
        Array.from(
          { length: Math.min(REP_CONCURRENCY, repIds.length) },
          worker,
        ),
      );
      return unionAccountIds(sets);
    });

  async function runLoad(
    kind: CompanySalesFilterKind,
    id: string,
  ): Promise<boolean> {
    if ((await exists(kind, id)) === false) return false;
    try {
      await (kind === 'salesRep'
        ? repAccountIds(id)
        : organizationAccountIds(id));
      return true;
    } catch (error) {
      geinsLogError(`loading the companies for ${kind} ${id} failed`, error);
      // The reads suppress their own toasts, so an organisation's many rep
      // queries raise one between them.
      if (isGeinsApiError(error)) void showGlobalErrorToast(error, {});
      return false;
    }
  }

  // Every filter change loads all picks again: callers share a running load, so
  // one failure raises one toast.
  const loads = new Map<string, Promise<boolean>>();
  function load(kind: CompanySalesFilterKind, id: string): Promise<boolean> {
    const key = cacheKey(kind, id);
    const running = loads.get(key);
    if (running) return running;
    const promise = runLoad(kind, id).finally(() => {
      if (loads.get(key) === promise) loads.delete(key);
    });
    loads.set(key, promise);
    return promise;
  }

  return {
    loadSalesRepOptions: () => options('salesRep'),
    loadSalesOrganizationOptions: () => options('salesOrganization'),
    accountIds: (kind, id) => loaded.get(cacheKey(kind, id)),
    load,
    reset: () => {
      generation++;
      loaded.clear();
      inFlight.clear();
      loads.clear();
    },
  };
}
