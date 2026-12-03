import type { SalesDistrictHolders, SalesDistrictSummary } from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import {
  getDistrictDeleteBlock,
  type SalesDistrictDeleteBlock,
} from '#shared/utils/sales-district';
import { useToast } from '@/components/ui/toast/use-toast';

export interface UseSalesDistrictDeleteReturnType {
  /** Bound to `DistrictDeleteDialog`'s `v-model:open`. */
  open: Ref<boolean>;
  district: Ref<SalesDistrictSummary | undefined>;
  /** Why the delete is refused, or `null` when it can go ahead. */
  block: Ref<SalesDistrictDeleteBlock | null>;
  /** Who loses the district; `undefined` when they couldn't be fetched. */
  holders: Ref<SalesDistrictHolders | undefined>;
  /** True while deciding which dialog to open. */
  checking: Ref<boolean>;
  deleting: Ref<boolean>;
  /** Decides refused vs. confirm, then opens the dialog. */
  requestDelete: (
    district: SalesDistrictSummary,
    knownHolders?: SalesDistrictHolders,
  ) => Promise<void>;
  /** Deletes the district; resolves `true` on success. */
  confirmDelete: () => Promise<boolean>;
}

/**
 * Delete flow for a district, shared by the list's row menu and the panel.
 * It picks the right dialog before opening it: refused (read-only, companies
 * placed, a rep's read-only grant) or a confirm that says who loses it.
 */
export function useSalesDistrictDelete(): UseSalesDistrictDeleteReturnType {
  const { t } = useI18n();
  const { toast } = useToast();
  const { customerApi } = useGeinsRepository();
  const { fetchHolders } = useSalesDistricts();
  const { geinsLogError } = useGeinsLog('composables/useSalesDistrictDelete');
  const entityKey = ENTITIES.district.key;

  const open = ref(false);
  const district = ref<SalesDistrictSummary>();
  const block = ref<SalesDistrictDeleteBlock | null>(null);
  const holders = ref<SalesDistrictHolders>();
  const checking = ref(false);
  const deleting = ref(false);

  async function requestDelete(
    target: SalesDistrictSummary,
    knownHolders?: SalesDistrictHolders,
  ) {
    // One check at a time: a second click would race the first's answer.
    if (checking.value) return;
    district.value = target;
    holders.value = knownHolders;
    block.value = getDistrictDeleteBlock(target);
    if (!block.value) {
      checking.value = true;
      try {
        holders.value ??= await fetchHolders(target._id);
      } catch (error) {
        // The confirm still opens, without the holder counts; the API
        // refuses a read-only grant on its own.
        geinsLogError('fetching district holders failed', error);
      } finally {
        checking.value = false;
      }
      block.value = getDistrictDeleteBlock(target, holders.value);
    }
    open.value = true;
  }

  async function confirmDelete(): Promise<boolean> {
    if (!district.value) return false;
    deleting.value = true;
    try {
      await customerApi.salesDistrict.delete(district.value._id);
      toast({ title: t('entity_deleted', { entityKey }), variant: 'positive' });
      open.value = false;
      return true;
    } catch (error) {
      // The global error toast already told the user.
      geinsLogError('deleting district failed', error);
      return false;
    } finally {
      deleting.value = false;
    }
  }

  return {
    open,
    district,
    block,
    holders,
    checking,
    deleting,
    requestDelete,
    confirmDelete,
  };
}
