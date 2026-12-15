<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import type {
  BulkAction,
  ChangelogEntry,
  CustomerCompanySummary,
  SalesDistrictHolders,
  SalesDistrictPlacedAccount,
  SalesDistrictSummary,
} from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import {
  diffDistrictCompanies,
  formatSalesSource,
  pickedAfterPartialSave,
} from '#shared/utils/sales-district';
import type { DistrictCompanyDiff } from '#shared/utils/sales-district';
import { useToast } from '@/components/ui/toast/use-toast';

/**
 * Add, rename and delete a district. In edit mode it also picks the companies
 * placed in it, saved one call per company, lists who holds it
 * (organisations and reps) — that's changed on the organisation or rep — and
 * shows its changelog. A read-only district (maintained by e.g. Monitor) opens
 * with everything disabled.
 */
const props = defineProps<{
  /** The district to edit; leave out to add one. */
  district?: SalesDistrictSummary;
}>();

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  /** Added or renamed — the list should refetch. */
  saved: [];
  deleted: [];
}>();

const { t } = useI18n();
const { toast } = useToast();
const { customerApi, changelogApi } = useGeinsRepository();
const { fetchHolders, fetchPlacedCompanies, fetchCompanies } =
  useSalesDistricts();
const { run: runBulk } = useBulkRunner();
const { geinsLogError } = useGeinsLog('components/district/DistrictPanel');
const {
  open: deleteOpen,
  district: deleteTarget,
  block: deleteBlock,
  holders: deleteHolders,
  checking: deleteChecking,
  deleting,
  requestDelete,
  confirmDelete,
} = useSalesDistrictDelete();

const entityKey = ENTITIES.district.key;
const isNew = computed(() => !props.district);
const readOnly = computed(() => !!props.district?.readOnly);

const form = useForm({
  validationSchema: toTypedSchema(
    z.object({
      name: z
        .string()
        .trim()
        .min(1, t('form.field_required'))
        .max(100, t('form.max_characters', { max: 100 })),
    }),
  ),
});
const { isDirty: formDirty, captureBaseline } = usePanelDirty(
  () => form.values,
);

const placed = ref<SalesDistrictPlacedAccount[]>([]);
const companies = ref<CustomerCompanySummary[]>([]);
const pickedIds = ref<string[]>([]);
const companiesLoading = ref(false);
const companiesError = ref(false);
const candidatesLoading = ref(false);
const candidatesError = ref(false);
const companiesDiff = computed(() =>
  diffDistrictCompanies(
    placed.value.map((company) => company._id),
    pickedIds.value,
    placed.value.filter((company) => company.readOnly).map((c) => c._id),
  ),
);
const isDirty = computed(
  () =>
    formDirty.value ||
    companiesDiff.value.add.length > 0 ||
    companiesDiff.value.remove.length > 0,
);

const saving = ref(false);
const holders = ref<SalesDistrictHolders>();
const holdersLoading = ref(false);
const holdersError = ref(false);

// The changelog's name for a district, like `salesorganization` and `salesrep`.
// A wrong name answers an empty list, not an error.
const CHANGELOG_ENTITY = 'salesdistrict';
const changelogEntries = ref<ChangelogEntry[]>([]);
const changelogLoading = ref(false);
const changelogError = ref(false);

// Drop answers to a district the panel has since moved on from.
let holdersRequestId = 0;
let companiesRequestId = 0;
let candidatesRequestId = 0;
let changelogRequestId = 0;

// The prop keeps the name the panel opened with, even after a rename here.
let savedName = '';

/** `retry` keeps the changes a partial save failed on picked. */
async function loadCompanies(
  districtId: string,
  retry?: { diff: DistrictCompanyDiff; failed: string[] },
) {
  const id = ++companiesRequestId;
  companiesLoading.value = true;
  companiesError.value = false;
  try {
    const placedResult = await fetchPlacedCompanies(districtId);
    if (id !== companiesRequestId) return;
    placed.value = placedResult;
    const savedIds = placedResult.map((company) => company._id);
    pickedIds.value = retry
      ? pickedAfterPartialSave(savedIds, retry.diff, retry.failed)
      : savedIds;
  } catch (error) {
    if (id !== companiesRequestId) return;
    geinsLogError('fetching district companies failed', error);
    companiesError.value = true;
  } finally {
    if (id === companiesRequestId) companiesLoading.value = false;
  }
}

// Every company in the account, for the quick add — apart from the placed
// list, which shouldn't wait on (or fail with) the much bigger load.
async function loadCandidates() {
  const id = ++candidatesRequestId;
  candidatesLoading.value = true;
  candidatesError.value = false;
  try {
    const result = await fetchCompanies();
    if (id === candidatesRequestId) companies.value = result;
  } catch (error) {
    if (id !== candidatesRequestId) return;
    geinsLogError('fetching companies failed', error);
    candidatesError.value = true;
  } finally {
    if (id === candidatesRequestId) candidatesLoading.value = false;
  }
}

async function loadHolders(districtId: string) {
  const id = ++holdersRequestId;
  holdersLoading.value = true;
  holdersError.value = false;
  try {
    const result = await fetchHolders(districtId);
    if (id === holdersRequestId) holders.value = result;
  } catch (error) {
    if (id !== holdersRequestId) return;
    geinsLogError('fetching district holders failed', error);
    holdersError.value = true;
  } finally {
    if (id === holdersRequestId) holdersLoading.value = false;
  }
}

async function loadChangelog(districtId: string) {
  const id = ++changelogRequestId;
  changelogLoading.value = true;
  changelogError.value = false;
  try {
    const entries = await changelogApi.getForEntity(
      CHANGELOG_ENTITY,
      districtId,
    );
    if (id === changelogRequestId) {
      changelogEntries.value = Array.isArray(entries) ? entries : [];
    }
  } catch (error) {
    if (id !== changelogRequestId) return;
    geinsLogError('fetching district changelog failed', error);
    changelogError.value = true;
  } finally {
    if (id === changelogRequestId) changelogLoading.value = false;
  }
}

watch(
  open,
  (value) => {
    if (!value) return;
    // `force` replaces instead of merging, so the last district's name never
    // leaks into this one.
    form.resetForm(
      { values: { name: props.district?.name ?? '' } },
      { force: true },
    );
    captureBaseline();
    savedName = props.district?.name ?? '';
    holders.value = undefined;
    placed.value = [];
    companies.value = [];
    pickedIds.value = [];
    changelogEntries.value = [];
    if (props.district) {
      loadHolders(props.district._id);
      loadCompanies(props.district._id);
      loadChangelog(props.district._id);
      if (!props.district.readOnly) loadCandidates();
    }
  },
  { immediate: true },
);

const panelTitle = computed(() =>
  isNew.value ? t('new_entity', { entityKey }) : (props.district?.name ?? ''),
);
const saveLabel = computed(() =>
  isNew.value ? t('add_entity', { entityKey }) : t('save'),
);

// No route takes the list as a diff, and the replace-all PUT fails as a whole:
// one call per company names what failed. A 422 is a read-only placement.
function saveCompanies(districtId: string, diff: DistrictCompanyDiff) {
  const adding = new Set(diff.add);
  const account = customerApi.salesDistrict.id(districtId).account;
  const action: BulkAction<undefined> = {
    key: 'district-companies',
    label: t('save'),
    icon: 'Save',
    perItem: {
      concurrency: 5,
      isSkipped: (error) => getErrorStatus(error) === 422,
      skippedMessage: (count) =>
        t('customers.bulk_district_skipped', { count }, count),
      failedTitle: () => t('error_updating_entity', { entityKey }),
      failedMessage: (count) =>
        t('districts.save_failed_kept', { count }, count),
    },
    run: (ids, _value, options) =>
      Promise.all(
        ids.map((id) =>
          adding.has(id)
            ? account.add(id, options)
            : account.remove(id, options),
        ),
      ),
    successMessage: () => t('entity_updated', { entityKey }),
  };
  return runBulk(action, [...diff.add, ...diff.remove], undefined, 'company');
}

async function handleSave() {
  // Enter in the name field submits too, past the disabled Save button.
  if (readOnly.value || (!isNew.value && !isDirty.value)) return;
  const { valid, values } = await form.validate();
  if (!valid || !values?.name) return;
  saving.value = true;
  try {
    if (props.district) {
      const districtId = props.district._id;
      const diff = companiesDiff.value;
      const renamed = values.name !== savedName;
      if (renamed) {
        await customerApi.salesDistrict.update(districtId, {
          name: values.name,
        });
        savedName = values.name;
      }
      if (!diff.add.length && !diff.remove.length) {
        toast({
          title: t('entity_updated', { entityKey }),
          variant: 'positive',
        });
      } else {
        // The runner toasts the outcome, success included.
        const result = await saveCompanies(districtId, diff);
        if (result.failed.length || result.skipped.length) {
          // Stay open on what landed, with the failed changes still picked.
          emit('saved');
          captureBaseline();
          loadCandidates();
          // The only save that leaves the panel open; refetch only if it
          // changed the district (skipped and failed companies didn't).
          if (renamed || result.succeeded.length) loadChangelog(districtId);
          await loadCompanies(districtId, { diff, failed: result.failed });
          return;
        }
      }
    } else {
      await customerApi.salesDistrict.create({ name: values.name });
      toast({ title: t('entity_created', { entityKey }), variant: 'positive' });
    }
    emit('saved');
    open.value = false;
  } catch (error) {
    // The global error toast already told the user.
    geinsLogError('saving district failed', error);
  } finally {
    saving.value = false;
  }
}

async function handleDeleteConfirm() {
  if (await confirmDelete()) {
    emit('deleted');
    open.value = false;
  }
}

const holderRows = computed(() => [
  ...(holders.value?.organizations ?? []).map((organization) => ({
    id: `organization-${organization._id}`,
    name: organization.name,
    meta: t('sales_organisation'),
    active: organization.active,
  })),
  ...(holders.value?.reps ?? []).map((rep) => ({
    id: `rep-${rep._id}`,
    name: rep.displayName || rep.apiUsername || rep._id,
    meta: rep.salesOrganizationName,
    active: rep.active,
  })),
]);
</script>

<template>
  <PanelEdit
    v-model:open="open"
    width="narrow"
    :title="panelTitle"
    :description="$t('districts.panel_description')"
    :entity-key="entityKey"
    :dirty="isDirty"
    :loading="saving"
    :save-disabled="!isNew && !isDirty"
    :save-label="saveLabel"
    @save="handleSave"
  >
    <template v-if="readOnly" #footer>
      <Button variant="outline" @click="open = false">
        {{ $t('close') }}
      </Button>
    </template>

    <Feedback v-if="readOnly" type="info" class="mb-6">
      <template #title>{{ $t('districts.read_only_title') }}</template>
      <template #description>
        {{
          $t('districts.read_only_description', {
            source: formatSalesSource(district?.source ?? ''),
          })
        }}
      </template>
    </Feedback>

    <form @submit.prevent="handleSave">
      <FormGridWrap>
        <FormGrid design="1">
          <FormField v-slot="{ componentField }" name="name">
            <FormItem>
              <FormLabel>{{ $t('name') }}</FormLabel>
              <FormControl>
                <Input
                  v-bind="componentField"
                  type="text"
                  :disabled="readOnly"
                  :placeholder="$t('districts.name_placeholder')"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          </FormField>
        </FormGrid>
      </FormGridWrap>
    </form>

    <template v-if="district">
      <!-- No edits mid-save: a full success closes the panel past the unsaved guard. -->
      <div class="mt-8 border-t pt-8" :inert="saving || undefined">
        <DistrictCompanies
          v-model="pickedIds"
          :district-id="district._id"
          :companies="companies"
          :placed="placed"
          :read-only="readOnly"
          :count="district.accountCount"
          :dirty="isDirty"
          :loading="companiesLoading"
          :error="companiesError"
          :candidates-loading="candidatesLoading"
          :candidates-error="candidatesError"
          @retry="loadCompanies(district._id)"
          @retry-candidates="loadCandidates()"
        />
      </div>

      <section class="mt-8 border-t pt-8">
        <ContentCardHeader
          size="md"
          heading-level="h3"
          :title="
            holders
              ? `${$t('districts.held_by')} (${holderRows.length})`
              : $t('districts.held_by')
          "
          :description="$t('districts.held_by_description')"
        />
        <div v-if="holdersLoading" class="mt-4 space-y-2">
          <Skeleton v-for="i in 2" :key="i" class="h-11 w-full rounded-lg" />
        </div>
        <Card v-else-if="holdersError" class="mt-4">
          <CardContent class="p-0">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="destructive">
                  <LucideTriangleAlert />
                </EmptyMedia>
                <EmptyTitle>{{ $t('feedback_error') }}</EmptyTitle>
                <EmptyDescription>{{ $t('error_try_again') }}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <ButtonIcon
                  icon="retry"
                  variant="secondary"
                  @click="loadHolders(district._id)"
                >
                  {{ $t('retry') }}
                </ButtonIcon>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
        <p
          v-else-if="!holderRows.length"
          class="text-muted-foreground mt-4 text-sm"
        >
          {{ $t('districts.no_holders') }}
        </p>
        <ul v-else class="mt-4 space-y-2">
          <li
            v-for="row in holderRows"
            :key="row.id"
            class="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
          >
            <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
            <span class="text-muted-foreground shrink-0 text-xs">
              {{ row.meta }}
            </span>
            <StatusBadge v-if="!row.active" :status="false" />
          </li>
        </ul>
      </section>

      <section class="mt-8 border-t pt-8">
        <ContentCardHeader
          size="md"
          heading-level="h3"
          :title="$t('changelog.tab_title')"
          :description="$t('districts.changelog_description')"
        />
        <div class="mt-4">
          <ContentChangelog
            :entries="changelogEntries"
            :loading="changelogLoading"
            :error="changelogError"
            @retry="loadChangelog(district._id)"
          />
        </div>
      </section>

      <div
        v-if="!readOnly"
        class="mt-8 flex items-center justify-between gap-4 border-t pt-8"
      >
        <ContentCardHeader
          size="md"
          heading-level="h3"
          :title="$t('delete_entity', { entityKey })"
          :description="$t('districts.delete_description')"
        />
        <Button
          size="sm"
          variant="secondary"
          :loading="deleteChecking"
          @click.stop="requestDelete(district, holders)"
        >
          {{ $t('delete') }}
        </Button>
      </div>

      <DistrictDeleteDialog
        v-model:open="deleteOpen"
        :district="deleteTarget"
        :block="deleteBlock"
        :holders="deleteHolders"
        :loading="deleting"
        @confirm="handleDeleteConfirm"
      />
    </template>
  </PanelEdit>
</template>
