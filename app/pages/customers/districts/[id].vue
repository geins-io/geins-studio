<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import * as z from 'zod';
import {
  TableMode,
  type ChangelogEntry,
  type SalesDistrict,
  type SalesDistrictBase,
  type SalesDistrictCreate,
  type SalesDistrictHolderRow,
  type SalesDistrictHolders,
  type SalesDistrictUpdate,
} from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import {
  districtHolderRows,
  formatSalesSource,
} from '#shared/utils/sales-district';
import type { ColumnDef } from '@tanstack/vue-table';
import { LucideUsersRound } from '#components';

const scope = 'pages/customers/districts/[id].vue';
const { t } = useI18n();
const { geinsLogError } = useGeinsLog(scope);
const breadcrumbsStore = useBreadcrumbsStore();
const { customerApi, changelogApi } = useGeinsRepository();
const { fetchHolders } = useSalesDistricts();

// The changelog's name for a district. A wrong name answers an empty list, not
// an error.
const CHANGELOG_ENTITY = 'salesdistrict';

// FORM
const formSchema = toTypedSchema(
  z.object({
    default: z.object({
      name: z
        .string()
        .trim()
        .min(1, t('entity_required', { entityKey: 'name' }))
        .max(100, t('form.max_characters', { max: 100 })),
    }),
  }),
);

const formValuesFrom = (data: { name?: string }) => ({
  default: { name: data.name ?? '' },
});

// The API trims the name, so spaces around it aren't a change.
const toDraft = (source: {
  _id?: string;
  name?: string;
}): SalesDistrictUpdate => ({
  _id: source._id,
  name: (source.name ?? '').trim(),
});

const entityBase: SalesDistrictCreate = { name: '' };

// The saved district: who maintains it, and its name for the delete dialog.
const district = ref<SalesDistrict>();
const readOnly = computed(() => !!district.value?.readOnly);

const tabs = [t('general'), t('changelog.tab_title')];
const changelogTab = 1;

// Saved with the page's Save, so picks count as unsaved changes until then. The
// getter runs only after setup.
const companies = useSalesDistrictCompanies({
  districtId: () => entityId.value,
});
const {
  picked: pickedCompanyIds,
  placed: placedCompanies,
  savedIds: savedCompanyIds,
  changes: companyChanges,
} = companies;
// The quick add's companies: loaded apart from the placed ones, which shouldn't
// wait on (or fail with) the much bigger load.
const companyOptions = useCompanyOptions();

const {
  entityKey,
  entityId,
  createMode,
  loading,
  newEntityUrl,
  entityListUrl,
  showSidebar,
  currentTab,
  entityDataCreate,
  entityDataUpdate,
  entityData,
  entityPageTitle,
  entityLiveStatus,
  entityFetchKey,
  refreshEntityData,
  form,
  formValid,
  formTouched,
  hasUnsavedChanges,
  unsavedChangesDialogOpen,
  setOriginalSavedData,
  cancelPendingFormSync,
  confirmLeave,
  createEntity,
  updateEntity,
  parseAndSaveData,
} = useEntityEdit<
  SalesDistrictBase,
  SalesDistrict,
  SalesDistrictCreate,
  SalesDistrictUpdate
>({
  entity: ENTITIES.district,
  repository: customerApi.salesDistrict,
  validationSchema: formSchema,
  initialEntityData: entityBase,
  initialUpdateData: toDraft(entityBase),
  externalChanges: companies.hasChanges,
  // With company changes, saving those toasts the outcome.
  updateToast: () => !companies.hasChanges.value,
  getInitialFormValues: (data) => formValuesFrom(data),
  reshapeEntityData: (entity) => toDraft(entity),
  parseEntityData: (entity) => {
    district.value = entity;
    breadcrumbsStore.setCurrentTitle(entityPageTitle.value);
    form.setValues(formValuesFrom(entity));
  },
  prepareCreateData: (formData): SalesDistrictCreate => ({
    name: formData.default.name.trim(),
  }),
  // From the form values, not the draft: the draft follows the form only after
  // a debounce, so a quick Save would send a stale name.
  prepareUpdateData: (formData): SalesDistrictUpdate => ({
    name: formData.default.name.trim(),
  }),
  onFormValuesChange: (values): void => {
    const name = values.default?.name;
    if (createMode.value) {
      entityDataCreate.value = { name: name ?? '' };
      return;
    }
    entityDataUpdate.value = toDraft({ _id: entityDataUpdate.value._id, name });
  },
});

const { handleFetchResult } = usePageError({
  entity: ENTITIES.district,
  entityId: entityId.value,
  scope,
});

// HELD BY
// Read-only: a district is given on the organisation or on the rep.
const holders = ref<SalesDistrictHolders>();
const holdersLoading = ref(false);
const holdersError = ref(false);
const loadHolders = async () => {
  holdersLoading.value = true;
  holdersError.value = false;
  try {
    holders.value = await fetchHolders(entityId.value);
  } catch (err) {
    geinsLogError('failed to fetch district holders:', err);
    holdersError.value = true;
  } finally {
    holdersLoading.value = false;
  }
};

type HolderRow = Omit<SalesDistrictHolderRow, 'type'> & { type: string };
const holderRows = computed<HolderRow[]>(() =>
  (holders.value ? districtHolderRows(holders.value) : []).map((row) => ({
    ...row,
    type: t(row.type),
    salesOrganization: row.salesOrganization || '–',
  })),
);

const { getColumns } = useColumns<HolderRow>();
// Built from a fixed row, so the columns don't wait for the holders.
const holderColumns: ColumnDef<HolderRow>[] = getColumns(
  [
    {
      _id: '',
      name: '',
      type: '',
      salesOrganization: '',
      active: true,
      url: '',
    },
  ],
  {
    sortable: false,
    excludeColumns: ['_id'],
    columnTypes: { name: 'link' },
    // Two kinds of page, so each row brings its own URL in a hidden column.
    linkColumns: { name: { url: '{id}', idField: 'url' } },
    columnTitles: {
      name: t('name'),
      type: t('type'),
      salesOrganization: t('sales_organisation'),
      active: t('status'),
    },
  },
);

// ACTIONS
const handleCreate = async () => {
  const { valid } = await form.validate();
  if (!valid) return;
  try {
    await createEntity();
  } catch (err) {
    geinsLogError('failed to create district:', err);
  }
};

// The name first, then one call per company. A company that fails stays picked,
// so Save stays enabled for a retry.
const handleSave = async () => {
  const { valid } = await form.validate();
  if (!valid) {
    currentTab.value = 0;
    return;
  }
  const renamed = form.values.default.name.trim() !== district.value?.name;
  if (renamed) {
    try {
      await updateEntity();
    } catch (err) {
      geinsLogError('failed to save district:', err);
      return;
    }
  }
  const companiesChanged = companies.hasChanges.value;
  if (companiesChanged) {
    loading.value = true;
    try {
      await companies.save();
    } finally {
      loading.value = false;
    }
  }
  // The quick add names each company's district.
  if (renamed || companiesChanged) companyOptions.load();
  if (currentTab.value === changelogTab) fetchChangelog();
};

// DELETE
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
// Delete waits for these so it opens the right dialog first time.
const deleteWaiting = computed(
  () => companies.loading.value || holdersLoading.value || deleteChecking.value,
);
const openDelete = async () => {
  if (!district.value) return;
  await nextTick();
  await requestDelete(
    {
      ...district.value,
      accountCount: companies.error.value
        ? district.value.accounts.length
        : savedCompanyIds.value.length,
    },
    holders.value,
  );
};
const handleDeleteConfirm = async () => {
  if (!(await confirmDelete())) return;
  // Nothing left to save, so leaving shouldn't ask about unsaved changes.
  cancelPendingFormSync();
  setOriginalSavedData();
  pickedCompanyIds.value = [...savedCompanyIds.value];
  await navigateTo(entityListUrl);
};

// CHANGELOG
const changelogEntries = ref<ChangelogEntry[]>([]);
const changelogLoading = ref(false);
const changelogError = ref(false);
const fetchChangelog = async () => {
  if (createMode.value) return;
  changelogLoading.value = true;
  changelogError.value = false;
  try {
    const entries = await changelogApi.getForEntity(
      CHANGELOG_ENTITY,
      entityId.value,
    );
    changelogEntries.value = Array.isArray(entries) ? entries : [];
  } catch (err) {
    geinsLogError('failed to fetch changelog:', err);
    changelogError.value = true;
  } finally {
    changelogLoading.value = false;
  }
};
watch(currentTab, (tab) => {
  if (tab === changelogTab) fetchChangelog();
});

// SUMMARY
// The count, with the names in a tooltip; a dash while they load or failed.
const namesItem = (
  label: string,
  names: string[] | undefined,
  itemKey: string,
): DataItem => {
  if (!names) return { label, value: '–' };
  if (!names.length) return { label, value: t('none') };
  return {
    label,
    value: names,
    names,
    displayType: DataItemDisplayType.Array,
    entityKey: itemKey,
  };
};

const summary = computed<DataItem[]>(() => {
  if (createMode.value) {
    const name = entityData.value?.name;
    return name
      ? [{ label: t('entity_name', { entityKey }), value: name }]
      : [];
  }
  return [
    {
      label: t('entity_id', { entityKey }),
      value: entityId.value,
      displayType: DataItemDisplayType.Copy,
    },
    namesItem(
      t('company', 2),
      companies.loading.value || companies.error.value
        ? undefined
        : placedCompanies.value.map((company) => company.name),
      'company',
    ),
    namesItem(
      t('districts.held_by'),
      holders.value && holderRows.value.map((row) => row.name),
      'holder',
    ),
  ];
});

const { summaryProps } = useEntityEditSummary({
  createMode,
  formTouched,
  summary,
  settingsSummary: computed<DataItem[]>(() => []),
  entityKey,
  entityLiveStatus,
  // A district has no active state.
  showActiveStatus: false,
});

// EDIT MODE LOADING
if (!createMode.value) {
  const { data, error, refresh } = await useAsyncData<SalesDistrict>(
    entityFetchKey.value,
    () => customerApi.salesDistrict.get(entityId.value),
  );
  refreshEntityData.value = refresh;

  onMounted(async () => {
    const entity = handleFetchResult<SalesDistrict>(error.value, data.value);
    // Started first, so the cards open on their skeletons, not on empty states.
    const lists = Promise.all([
      companies.load(),
      loadHolders(),
      !entity.readOnly && companyOptions.load(),
    ]);
    await parseAndSaveData(entity);
    await lists;
  });
}
</script>

<template>
  <DialogUnsavedChanges
    v-model:open="unsavedChangesDialogOpen"
    :entity-key="entityKey"
    :loading="loading"
    @confirm="confirmLeave"
  />
  <DistrictDeleteDialog
    v-model:open="deleteOpen"
    :district="deleteTarget"
    :block="deleteBlock"
    :holders="deleteHolders"
    :loading="deleting"
    @confirm="handleDeleteConfirm"
  />

  <ContentEditWrap>
    <template #header>
      <ContentHeader :title="entityPageTitle" :entity-key="entityKey">
        <ContentActionBar>
          <ButtonIcon
            v-if="!createMode"
            icon="save"
            :loading="loading"
            :disabled="readOnly || !hasUnsavedChanges || loading"
            @click="handleSave"
          >
            {{ $t('save_entity', { entityKey }) }}
          </ButtonIcon>
          <DropdownMenu v-if="!createMode">
            <DropdownMenuTrigger as-child>
              <Button class="p-1" size="icon" variant="secondary">
                <LucideMoreHorizontal class="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem as-child>
                <NuxtLink :to="newEntityUrl">
                  <LucidePlus class="mr-2 size-4" />
                  <span>{{ $t('new_entity', { entityKey }) }}</span>
                </NuxtLink>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                :disabled="readOnly || deleteWaiting"
                @click="openDelete"
              >
                <LucideLoader2
                  v-if="deleteWaiting"
                  class="mr-2 size-4 animate-spin"
                />
                <LucideTrash v-else class="mr-2 size-4" />
                <span>{{ $t('delete_entity', { entityKey }) }}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </ContentActionBar>
        <template v-if="!createMode" #tabs>
          <ContentEditTabs v-model:current-tab="currentTab" :tabs="tabs" />
        </template>
        <template v-if="!createMode" #changes>
          <ContentEditHasChanges :changes="hasUnsavedChanges" />
        </template>
      </ContentHeader>
    </template>

    <ContentEditMain :show-sidebar="showSidebar">
      <KeepAlive>
        <ContentEditMainContent
          v-if="currentTab === 0"
          :key="`tab-${currentTab}`"
        >
          <form class="contents" @submit.prevent>
            <ContentEditCard
              :title="
                createMode ? $t('entity_details', { entityKey }) : $t('details')
              "
              :description="
                createMode ? $t('districts.create_description') : ''
              "
              :create-mode="createMode"
              :step-valid="formValid"
            >
              <FormGridWrap>
                <FormGrid design="1">
                  <FormField v-slot="{ componentField }" name="default.name">
                    <FormItem>
                      <FormLabel>
                        {{ $t('entity_name', { entityKey }) }}
                      </FormLabel>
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
            </ContentEditCard>
            <div v-if="createMode" class="flex flex-row justify-end gap-4">
              <Button variant="secondary" as-child>
                <NuxtLink :to="entityListUrl">
                  {{ $t('cancel') }}
                </NuxtLink>
              </Button>
              <Button
                type="submit"
                :loading="loading"
                :disabled="!formValid || loading"
                @click="handleCreate"
              >
                {{ $t('create_entity', { entityKey }) }}
              </Button>
            </div>
          </form>
          <template v-if="!createMode">
            <!-- No picks mid-save: the save settles on the ones it started with. -->
            <DistrictCompanies
              v-model="pickedCompanyIds"
              :inert="loading || undefined"
              :district-id="entityId"
              :companies="companyOptions.options.value"
              :placed="placedCompanies"
              :changes="companyChanges"
              :read-only="readOnly"
              :loading="companies.loading.value"
              :error="companies.error.value"
              :candidates-loading="companyOptions.loading.value"
              :candidates-error="companyOptions.error.value"
              @retry="companies.load()"
              @retry-candidates="companyOptions.load()"
            />
            <ContentEditCard
              :title="$t('districts.held_by')"
              :description="$t('districts.held_by_description')"
            >
              <TableView
                entity-key="holder"
                :mode="TableMode.Simple"
                :columns="holderColumns"
                :data="holderRows"
                :init-visibility-state="{ url: false }"
                :loading="holdersLoading"
                :error="holdersError"
                :on-retry="loadHolders"
                :empty-icon="LucideUsersRound"
                :empty-description="$t('districts.no_holders')"
                :pinned-state="null"
              />
            </ContentEditCard>
          </template>
        </ContentEditMainContent>
      </KeepAlive>
      <KeepAlive>
        <ContentEditMainContent
          v-if="currentTab === changelogTab && !createMode"
          :key="`tab-${currentTab}`"
        >
          <ContentEditCard
            :title="$t('changelog.tab_title')"
            :description="$t('districts.changelog_description')"
          >
            <ContentChangelog
              :entries="changelogEntries"
              :loading="changelogLoading"
              :error="changelogError"
              @retry="fetchChangelog"
            />
          </ContentEditCard>
        </ContentEditMainContent>
      </KeepAlive>
      <template #sidebar>
        <ContentEditSummary v-bind="summaryProps">
          <template v-if="readOnly" #before-summary>
            <Item variant="outline" data-test="district-read-only">
              <ItemMedia variant="icon">
                <LucideLock class="text-muted-foreground" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{{ $t('districts.read_only_title') }}</ItemTitle>
                <ItemDescription>
                  {{
                    $t('managed_externally_in', {
                      source: formatSalesSource(district?.source ?? ''),
                    })
                  }}
                </ItemDescription>
              </ItemContent>
            </Item>
          </template>
        </ContentEditSummary>
      </template>
    </ContentEditMain>
  </ContentEditWrap>
</template>
