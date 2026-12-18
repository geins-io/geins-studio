<script setup lang="ts">
import {
  TableMode,
  type CustomerCompanyOption,
  type EntityBaseWithName,
  type SalesOrganizationGrantIds,
} from '#shared/types';
import { filterCompanyOptions } from '#shared/utils/company-options';
import type { ColumnDef, Row, Table } from '@tanstack/vue-table';
import { Checkbox } from '#components';

/**
 * Browse for the organisation's grants: districts and single companies,
 * picked from tables. The picks are a draft until Save, which emits them;
 * the parent drops a company a picked district already gives. Such a company
 * shows checked and locked, and a warning above Save says it goes.
 */
const props = defineProps<{
  /** The grants on screen; the draft starts from them on every open. */
  selection: SalesOrganizationGrantIds;
  districts: Pick<EntityBaseWithName, '_id' | 'name'>[];
  /** Active companies per district id. */
  districtCounts: Map<string, number>;
  companies: CustomerCompanyOption[];
}>();

const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ save: [selection: SalesOrganizationGrantIds] }>();

const { t } = useI18n();
const { getBasicHeaderStyle, getBasicCellStyle } = useColumns<GrantRow>();

type GrantOption = 'district' | 'company';
interface GrantRow extends Pick<EntityBaseWithName, '_id' | 'name'> {
  /** Companies: the district's name, or why it's locked. Districts: the company count. */
  detail: string;
  /** Set when a picked district already gives this company. */
  lockedBy?: string;
  muted?: boolean;
}

const current = ref<GrantOption>('district');
const search = ref('');
const noDistrictOnly = ref(false);
const draft = ref<SalesOrganizationGrantIds>({
  districtIds: [],
  accountIds: [],
});

watch(open, (isOpen) => {
  if (!isOpen) return;
  draft.value = {
    districtIds: [...props.selection.districtIds],
    accountIds: [...props.selection.accountIds],
  };
  current.value = 'district';
  search.value = '';
  noDistrictOnly.value = false;
});

const selectOption = (option: GrantOption) => {
  current.value = option;
  search.value = '';
};

const districtNames = computed(
  () => new Map(props.districts.map((d) => [d._id, d.name])),
);
const districtName = (id: string) => districtNames.value.get(id) || id;

const districtRows = computed<GrantRow[]>(() => {
  const term = search.value.trim().toLowerCase();
  return props.districts
    .filter((d) => !term || d.name.toLowerCase().includes(term))
    .map((d) => ({
      _id: d._id,
      name: d.name,
      detail: String(props.districtCounts.get(d._id) ?? 0),
    }));
});

const companyRows = computed<GrantRow[]>(() =>
  filterCompanyOptions(props.companies, {
    search: search.value,
    inNoSalesDistrict: noDistrictOnly.value,
  }).map((company) => {
    const name = company.salesDistrictId
      ? company.salesDistrictName || districtName(company.salesDistrictId)
      : '';
    const lockedBy = isCoveredCompany(company, draft.value.districtIds)
      ? name
      : undefined;
    return {
      _id: company._id,
      name: company.name,
      detail: lockedBy
        ? t('sales_organisations.through_district_name', { district: lockedBy })
        : name || t('no_entity', { entityKey: 'district' }),
      lockedBy,
      muted: !name,
    };
  }),
);

const rows = computed(() =>
  current.value === 'district' ? districtRows.value : companyRows.value,
);

// The host drops these on Save; said here so it's read before saving.
const droppedMessage = computed(() => {
  const { districtIds, accountIds } = coveredCompanies(
    draft.value.accountIds,
    draft.value.districtIds,
    props.companies,
  );
  const count = accountIds.length;
  if (!count) return '';
  if (districtIds.length > 1) {
    return t('sales_organisations.grants_dropped_districts', { count });
  }
  const [district = ''] = districtIds;
  // Like the company rows: the company's own district name first, as the
  // district list may not be in.
  const name =
    props.companies.find((c) => c.salesDistrictId === district)
      ?.salesDistrictName || districtName(district);
  return t(
    'sales_organisations.grants_dropped_district',
    { count, district: name },
    count,
  );
});
const picked = computed(
  () =>
    new Set(
      current.value === 'district'
        ? draft.value.districtIds
        : draft.value.accountIds,
    ),
);

const setPicked = (ids: string[], on: boolean) => {
  const key = current.value === 'district' ? 'districtIds' : 'accountIds';
  const list = draft.value[key];
  draft.value = {
    ...draft.value,
    [key]: on
      ? [...list, ...ids.filter((id) => !list.includes(id))]
      : list.filter((id) => !ids.includes(id)),
  };
};

// The page's pickable rows, for the header checkbox.
const pickableIds = (table: Table<GrantRow>) =>
  table
    .getRowModel()
    .rows.filter((row) => !row.original.lockedBy)
    .map((row) => row.original._id);
const headerState = (table: Table<GrantRow>): boolean | 'indeterminate' => {
  const ids = pickableIds(table);
  const count = ids.filter((id) => picked.value.has(id)).length;
  if (count && count === ids.length) return true;
  return count ? 'indeterminate' : false;
};

const header =
  (title: string) =>
  ({ table }: { table: Table<GrantRow> }) =>
    h('div', { class: getBasicHeaderStyle(table) }, title);

// Not TableView's own `select` column: its selection is per loaded row, and
// these rows are filtered here, so it would drop picks that are filtered out.
const columns = computed<ColumnDef<GrantRow>[]>(() => [
  {
    id: 'pick',
    size: 40,
    maxSize: 40,
    enableSorting: false,
    enableHiding: false,
    header: ({ table }: { table: Table<GrantRow> }) =>
      h(
        'div',
        {
          class: cn(
            getBasicHeaderStyle(table),
            'flex items-center justify-center px-1',
          ),
        },
        h(Checkbox, {
          modelValue: headerState(table),
          disabled: !pickableIds(table).length,
          'onUpdate:model-value': (value: boolean | 'indeterminate') =>
            setPicked(pickableIds(table), value === true),
          ariaLabel: t('select_all'),
        }),
      ),
    cell: ({ table, row }: { table: Table<GrantRow>; row: Row<GrantRow> }) =>
      h(
        'div',
        {
          class: cn(
            getBasicCellStyle(table),
            'flex items-center justify-center px-3',
          ),
        },
        h(Checkbox, {
          modelValue: !!row.original.lockedBy || picked.value.has(row.id),
          disabled: !!row.original.lockedBy,
          'onUpdate:model-value': (value: boolean | 'indeterminate') =>
            setPicked([row.original._id], value === true),
          ariaLabel: t('select_row'),
        }),
      ),
  },
  {
    id: 'name',
    accessorKey: 'name',
    enableSorting: false,
    header: header(current.value === 'district' ? t('district') : t('company')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: cn(getBasicCellStyle(table), 'font-medium') },
        row.original.name,
      ),
  },
  {
    id: 'detail',
    accessorKey: 'detail',
    size: 200,
    enableSorting: false,
    header: header(
      current.value === 'district' ? t('company', 2) : t('district'),
    ),
    cell: ({ table, row }) =>
      h(
        'div',
        {
          class: cn(
            getBasicCellStyle(table),
            current.value === 'district' && 'tabular-nums',
            (row.original.muted || row.original.lockedBy) &&
              'text-muted-foreground',
          ),
        },
        row.original.detail,
      ),
  },
]);

const filtered = computed(
  () =>
    !!search.value.trim() ||
    (current.value === 'company' && noDistrictOnly.value),
);
const clearFilters = () => {
  search.value = '';
  noDistrictOnly.value = false;
};

const save = () => {
  emit('save', draft.value);
  open.value = false;
};
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent width="wide">
      <SheetHeader>
        <SheetTitle>
          {{ $t('entity_selection', { entityKey: 'company' }) }}
        </SheetTitle>
        <SheetDescription>
          {{ $t('selector_panel_description') }}
        </SheetDescription>
      </SheetHeader>
      <SheetBody
        class="p-0 max-md:pb-14 md:flex md:h-[calc(100vh-10.1rem)] md:p-0"
      >
        <div class="w-full shrink-0 px-4 pt-3 md:w-48 md:py-3">
          <ContentHeading>{{ $t('select_from') }}</ContentHeading>
          <LayoutSidebarNav>
            <LayoutSidebarNavItem
              v-for="option in ['district', 'company'] as const"
              :id="option"
              :key="option"
              :current="option === current"
              :data-test="`grant-option-${option}`"
              @click="selectOption(option)"
            >
              {{ $t(option, 2) }}
              <span
                v-if="
                  (option === 'district' ? draft.districtIds : draft.accountIds)
                    .length
                "
                class="text-muted-foreground tabular-nums"
              >
                ({{
                  (option === 'district' ? draft.districtIds : draft.accountIds)
                    .length
                }})
              </span>
            </LayoutSidebarNavItem>
          </LayoutSidebarNav>
        </div>
        <div class="@container w-full border-l px-4 py-3">
          <ContentHeading>{{ $t('select') }}</ContentHeading>
          <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div class="relative w-full @2xl:max-w-sm">
              <Input
                v-model="search"
                class="w-full pl-8"
                :placeholder="$t('filter_entity', { entityKey: current }, 2)"
                data-test="grant-search"
              />
              <span
                class="absolute inset-y-0 start-0 flex items-center justify-center px-3"
              >
                <LucideSearch class="text-foreground size-4" />
              </span>
            </div>
            <div v-if="current === 'company'" class="flex items-center gap-2">
              <Switch
                id="grant-no-district"
                v-model="noDistrictOnly"
                data-test="grant-no-district"
              />
              <Label for="grant-no-district" class="text-sm font-normal">
                {{ $t('sales_organisations.only_no_district') }}
              </Label>
            </div>
          </div>
          <!-- 4rem shorter while the drop warning shows in the footer, so the body doesn't scroll. -->
          <TableView
            :key="current"
            :columns="columns"
            :data="rows"
            :entity-key="current"
            :mode="TableMode.Simple"
            :pinned-state="{}"
            :filtered="filtered"
            :max-height="
              droppedMessage ? 'calc(100vh - 26rem)' : 'calc(100vh - 22rem)'
            "
            @clear-filters="clearFilters"
          />
        </div>
      </SheetBody>
      <SheetFooter class="flex-wrap">
        <Feedback
          v-if="droppedMessage"
          type="warning"
          class="w-full"
          data-test="grant-panel-dropped"
        >
          <template #title>{{ droppedMessage }}</template>
        </Feedback>
        <SheetClose as-child>
          <Button variant="outline">{{ $t('cancel') }}</Button>
        </SheetClose>
        <Button data-test="grant-panel-save" @click="save">
          {{ $t('save') }}
        </Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
