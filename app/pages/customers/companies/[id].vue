<script setup lang="ts">
// =====================================================================================
// IMPORTS & TYPES
// =====================================================================================
// Intent: Explicit imports for types, schemas, and components not auto-imported by Nuxt.
// Only add imports here that Nuxt auto-import does not cover (e.g. zod, shared types, specific components).
import { toTypedSchema } from '@vee-validate/zod';
import { createReusableTemplate } from '@vueuse/core';
import * as z from 'zod';
import {
  DataItemDisplayType,
  TableMode,
  SelectorCondition,
  type CustomerCompanyApiOptions,
  type CompanyBuyerList,
  type CompanyPriceListRow,
} from '#shared/types';
import {
  addressesForUpdate,
  removeCompanyAddress,
  upsertCompanyAddress,
} from '#shared/utils/company-address';
import {
  findDistrictPlacement,
  salesRepLabel,
  sameSalesReps,
} from '#shared/utils/company-sales';
import {
  ENTITIES,
  NEW_ENTITY_URL_SEGMENT,
  entityEditUrl,
  entityNewUrl,
} from '#shared/utils/entities';
import {
  getFreeCompanyPriceListSlots,
  getPriceListSource,
  isErpControlledCompany,
  isOwnAccountPriceList,
} from '#shared/utils/price-list';
import { formatSalesSource } from '#shared/utils/sales-district';
import { Button, type ButtonVariants } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import { useToast } from '@/components/ui/toast/use-toast';
import type { ColumnDef, Table } from '@tanstack/vue-table';
import {
  ButtonIcon,
  LucideLock,
  LucidePackage,
  LucideUser,
  LucideX,
  TableCellSwitch,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '#components';

// =====================================================================================
// COMPOSABLES & STORES
// =====================================================================================
// Intent: Initialize all composables and Pinia stores used across this page.
// Order matters — some composables depend on values from earlier ones (e.g. useGeinsRepository before API calls).
// Add new composables here; do not scatter initialization throughout the file.
const scope = 'pages/customers/companies/[id].vue';
const { customerApi } = useGeinsRepository();
const {
  hasValidatedVat,
  vatValid,
  vatInvalid,
  vatValidating,
  vatNumberValidated,
  vatValidationSummary,
  extractCompanyGroupsFromTags,
  convertCompanyGroupsToTags,
  validateVatNumber,
  getAddresses,
  addressSchema,
} = useCustomerCompanies();
const { t } = useI18n();
const { geinsLogError } = useGeinsLog(scope);
const accountStore = useAccountStore();
const { toast } = useToast();
const viewport = useViewport();
const breadcrumbsStore = useBreadcrumbsStore();

// =====================================================================================
// FORM VALIDATION SCHEMA
// =====================================================================================
// Intent: Define Zod validation schemas converted via toTypedSchema for vee-validate.
// addressSchema (shared via useCustomerCompanies) is reused for billing and shipping and by
// the address edit panel. stepValidationMap (below) ties form steps to schema segments.
// Keep schema in sync with the form fields in the <template>.
const isCreateMode = useRoute().params.id === NEW_ENTITY_URL_SEGMENT;

const formSchema = toTypedSchema(
  z.object({
    details: z
      .object({
        name: z.string().min(1, { message: t('form.field_required') }),
        vatNumber: isCreateMode
          ? z.string().min(1, { message: t('form.field_required') })
          : z.string().optional(),
        externalId: z.string().optional(),
        channels: z.array(z.string()).min(1, {
          message: t('form.field_required'),
        }),
        salesDistrictId: z.string().optional(),
        salesReps: z.array(z.string()).optional(),
        tags: z.array(z.string()).optional(),
      })
      .required(),
    addresses: z.object({
      billing: addressSchema,
      shipping: addressSchema.optional(),
    }),
  }),
);

// =====================================================================================
// ENTITY DATA SETUP
// =====================================================================================
// Intent: Define default/template objects used as initial state for create and update modes.
// entityBase and addressBase are passed to useEntityEdit. Ensure every field has a sensible default.
const entityBase: CustomerCompanyCreate = {
  name: '',
  active: true,
  vatNumber: '',
  externalId: '',
  channels: [],
  tags: [],
  addresses: [],
  buyers: [],
  exVat: false,
  limitedProductAccess: false,
  priceLists: [],
};

const addressBase: AddressBase = {
  email: '',
  phone: '',
  company: '',
  firstName: '',
  lastName: '',
  addressLine1: '',
  addressLine2: '',
  zip: '',
  city: '',
  region: '',
  country: '',
};

// =====================================================================================
// UI STATE MANAGEMENT
// =====================================================================================
// Intent: Local reactive state for UI concerns — tabs, steps, address toggles, company groups.
// This is NOT entity data; it's presentation state. Keep UI state separate from entity/form data.
// Tabs & Steps
const tabs = [
  t('general'),
  t('buyer', 2),
  t('navigation.pricing'),
  t('order', 2),
  t('settings'),
];

const totalCreateSteps = 2;
const { currentStep, nextStep, previousStep } =
  useStepManagement(totalCreateSteps);

// Address management
const billingAddress = ref<AddressUpdate>({
  ...addressBase,
  addressType: 'billing',
});
const shippingAddress = ref<AddressUpdate>({
  ...addressBase,
  addressType: 'shipping',
});
const addShippingAddress = ref(false);

// `PATCH` replaces the whole list, so edits keep every address and its type.
let savedAddresses: string | undefined;

const showAddresses = (addresses: AddressUpdate[] = []) => {
  const billing = addresses.find(
    (address) =>
      address.addressType === 'billing' ||
      address.addressType === 'billingandshipping',
  );
  billingAddress.value = billing
    ? { ...billing }
    : { ...addressBase, addressType: 'billing' };
  const shipping = addresses.find(
    (address) => address.addressType === 'shipping',
  );
  shippingAddress.value = shipping
    ? { ...shipping }
    : { ...addressBase, addressType: 'shipping' };
  addShippingAddress.value = !!shipping;
};

const stepValidationMap: Record<number, string> = {
  1: 'details',
  2: addShippingAddress.value ? 'addresses' : 'billing',
};

// Company data
const companyGroups = ref<string[]>([]);
const companyTags = ref<EntityBaseWithName[]>([]);

// Form validation
const createDisabled = ref(true);

// Company set prices: the company's own lists save with "Save company", so their
// switches, drafts and edited content count as unsaved changes until saved (see
// COMPANY SET PRICES). The getters and the hook run only after setup.
const {
  entries: companyPriceLists,
  visibleEntries: visibleCompanyPriceLists,
  hasChanges: companyPriceListHasChanges,
  loaded: companyPriceListsLoaded,
  merge: mergeCompanyPriceLists,
  addDraft: addCompanyPriceListDraft,
  loadSource: loadCompanyPriceListSource,
  removeDraft: removeCompanyPriceListDraft,
  markForDeletion: markCompanyPriceListForDeletion,
  seedFor: companyPriceListSeed,
  save: saveCompanyPriceLists,
} = useCompanyPriceLists({
  companyId: () => entityId.value,
  company: () => entityData.value,
  onSaved: async (entry, saved, action) => {
    // A switch-only save leaves the editor's edits alone; saved content or a new
    // list re-seeds it (and refreshes its counts).
    if (action === 'create' || action === 'update') {
      await companyPriceEditors.get(entry.key)?.afterSave(saved);
    }
  },
});
// Set by a watch in the sales section, once the entity edit refs exist.
const salesRepsHaveChanges = ref(false);
// Reps and district can't be edited until their data is in: the reps are read
// from it, and it says whether an import has locked the district.
const salesLoading = ref(false);
// A company can be linked to one organisation only, so one that already is an
// organisation can't start another. Off until the company has loaded.
const canStartSalesOrganization = ref(false);

// =====================================================================================
// ENTITY EDIT COMPOSABLE
// =====================================================================================
// Intent: Central CRUD orchestrator — provides create/update/delete, form binding, unsaved changes.
// Configuration callbacks transform data between API shape and form shape.
// Do NOT duplicate CRUD logic outside this composable.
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
  refreshEntityData,
  entityFetchKey,
  form,
  formValid,
  formTouched,
  validateOnChange,
  hasUnsavedChanges,
  unsavedChangesDialogOpen,
  confirmLeave,
  createEntity,
  updateEntity,
  deleteEntity,
  parseAndSaveData,
  validateSteps,
} = useEntityEdit<
  CustomerCompanyBase,
  CustomerCompany,
  CustomerCompanyCreate,
  CustomerCompanyUpdate,
  CustomerCompanyApiOptions
>({
  entity: ENTITIES.company,
  repository: customerApi.company,
  validationSchema: formSchema,
  initialEntityData: entityBase,
  initialUpdateData: entityBase,
  stepValidationMap,
  // Reps are compared with their saved grants (salesRepsHaveChanges), not the
  // load-time snapshot: a save can grant reps and still fail on the company.
  excludeSaveFields: ['salesReps'],
  externalChanges: computed(
    () =>
      companyPriceListHasChanges.value ||
      (!salesLoading.value && salesRepsHaveChanges.value),
  ),
  getInitialFormValues: (entityData) => ({
    details: {
      name: entityData.name || '',
      vatNumber: entityData.vatNumber || '',
      externalId: entityData.externalId || '',
      channels: entityData.channels || [],
      salesDistrictId: entityData.salesDistrictId || '',
      salesReps: [],
      tags: companyGroups.value,
    },
    addresses: {
      billing: billingAddress.value,
      shipping: shippingAddress.value,
    },
  }),
  parseEntityData: (company: CustomerCompany) => {
    breadcrumbsStore.setCurrentTitle(entityPageTitle.value);
    buyers.value = company.buyers || [];
    buyersList.value = company.buyers.map((buyer) => {
      return {
        ...buyer,
        priceLists: createTooltip({
          items: buyer.priceLists || [],
          entityKey: 'price_list',
          formatter: (priceList) => `${priceList?.name}`,
          t,
        }),
      };
    });
    entityLiveStatus.value = company.active || false;
    companyGroups.value = extractCompanyGroupsFromTags(company.tags || []);
    const priceLists = company.priceLists || [];
    addedPriceLists.value = priceLists.filter(
      (pl) => !isOwnAccountPriceList(pl, company._id),
    );
    ownAccountPriceLists.value = priceLists.filter((pl) =>
      isOwnAccountPriceList(pl, company._id),
    );
    // Runs on every reload (e.g. after the buyer panel closes); merging keeps
    // unsaved switch changes and drafts.
    mergeCompanyPriceLists(ownAccountPriceLists.value);

    showAddresses(company.addresses);
    savedAddresses = JSON.stringify(entityDataUpdate.value.addresses);

    savedDistrictId.value = company.salesDistrictId || '';
    canStartSalesOrganization.value = !company.salesOrganizationId;
    // The field keeps its reps until loadSales has read them again.
    const currentSalesRepIds: string[] = form.values.details?.salesReps ?? [];
    entityDataUpdate.value.salesReps = [...currentSalesRepIds];

    form.setValues({
      details: {
        name: company.name || '',
        vatNumber: company.vatNumber || '',
        externalId: company.externalId || '',
        channels: company.channels || [],
        salesDistrictId: savedDistrictId.value,
        salesReps: [...currentSalesRepIds],
        tags: companyGroups.value,
      },
      addresses: {
        billing: billingAddress.value,
        shipping: shippingAddress.value,
      },
    });

    // Not awaited: a slow one would leave the form empty, and edits made
    // meanwhile would end up in the unsaved-changes baseline.
    void validateVatNumber(company.vatNumber);
    void loadSalesOrganization(company.salesOrganizationId);
    void loadSales();
  },
  prepareCreateData: (formData) => {
    const addresses = getAddresses(
      { ...billingAddress.value, ...formData.addresses?.billing },
      addShippingAddress.value
        ? { ...shippingAddress.value, ...formData.addresses?.shipping }
        : undefined,
    );
    const tags = convertCompanyGroupsToTags(companyGroups.value);

    return {
      ...entityBase,
      ...formData.details,
      addresses,
      tags,
      // Reps are granted on the rep, once the company exists.
      salesReps: undefined,
      // Placing needs sales organisation write access, so "no district" isn't sent.
      salesDistrictId: formData.details.salesDistrictId || undefined,
    };
  },
  prepareUpdateData: (formData, entity) => {
    const tags = convertCompanyGroupsToTags(companyGroups.value);
    const { salesDistrictId } = formData.details;
    return {
      ...entity,
      ...formData.details,
      addresses: addressesForUpdate(entity?.addresses, savedAddresses),
      tags,
      // Saved through the reps' own grants (saveSalesReps); the field is deprecated.
      salesReps: undefined,
      // Sent only when changed, so an open page can't move a company back.
      salesDistrictId:
        salesDistrictId !== savedDistrictId.value ? salesDistrictId : undefined,
    };
  },
  reshapeEntityData: (entityData) => {
    return {
      ...entityData,
      // The last loaded grants, until loadSales reads them again.
      salesReps: [...companySalesReps.value.direct],
      salesDistrictId: entityData.salesDistrictId || '',
      // The account update keeps the company's own lists when `priceLists`
      // leaves them out, so only connected (shared) lists round-trip.
      priceLists: entityData.priceLists
        ?.filter(
          (priceList) => !isOwnAccountPriceList(priceList, entityData._id),
        )
        .map((priceList) => priceList._id),
      buyers: undefined,
    };
  },
  onFormValuesChange: async (values) => {
    companyGroups.value = values.details.tags || [];
    const tags = convertCompanyGroupsToTags(companyGroups.value);

    if (createMode.value) {
      entityDataCreate.value = {
        ...entityDataCreate.value,
        ...values.details,
        addresses: getAddresses(
          { ...billingAddress.value, ...values.addresses?.billing },
          addShippingAddress.value
            ? { ...shippingAddress.value, ...values.addresses?.shipping }
            : undefined,
        ),
        tags,
      };
    } else {
      // An existing company's addresses change only through the address panels.
      entityDataUpdate.value = {
        ...entityDataUpdate.value,
        ...values.details,
        tags,
      };
    }
    if (entityData.value?.vatNumber) {
      await validateVatNumber(entityData.value.vatNumber);
    }
  },
});

// =====================================================================================
// ERROR HANDLING SETUP
// =====================================================================================
// Intent: Page-level error handling for API fetch failures.
// handleFetchResult validates the initial data load and redirects on 404.

const { handleFetchResult } = usePageError({
  entity: ENTITIES.company,
  entityId: entityId.value,
  scope,
});

// =====================================================================================
// SALES: DISTRICT & SALES REPS
// =====================================================================================
// Intent: The company's district (an account field) and the reps granted it directly
// (saved on each rep, before the company — see handleUpdateCompany). Started in
// parseEntityData, so every reload refetches them with the coverage.
const {
  districts,
  salesReps,
  salesRepOptions,
  companySalesReps,
  load: loadCompanySales,
  saveSalesReps,
  loadDistricts,
  salesOrganization,
  salesOrganizationRepCount,
  loadSalesOrganization,
} = useCompanySales(() => entityId.value);

watch(
  [() => entityDataUpdate.value.salesReps, () => companySalesReps.value.direct],
  ([current, saved]) => {
    salesRepsHaveChanges.value = !sameSalesReps(current ?? [], saved);
  },
  { deep: true },
);

let latestSalesLoad = 0;
async function loadSales(): Promise<void> {
  const current = ++latestSalesLoad;
  salesLoading.value = true;
  await loadCompanySales();
  if (current !== latestSalesLoad) return;
  const { direct } = companySalesReps.value;
  entityDataUpdate.value.salesReps = [...direct];
  form.setFieldValue('details.salesReps', [...direct], false);
  salesLoading.value = false;
}

const NO_DISTRICT = 'none';
const savedDistrictId = ref('');

const districtOptions = computed(() =>
  [...districts.value].sort((a, b) => a.name.localeCompare(b.name)),
);
const savedDistrict = computed(() =>
  districts.value.find((district) => district._id === savedDistrictId.value),
);
const districtPlacement = computed(() =>
  findDistrictPlacement(districts.value, savedDistrictId.value, entityId.value),
);
// An imported placement can't be moved, and nothing can be placed in an imported district.
const districtLocked = computed(() => !!districtPlacement.value?.readOnly);
const districtDisabled = (district: SalesDistrict) =>
  district.readOnly && district._id !== savedDistrictId.value;
const toDistrictId = (value: unknown) =>
  value === NO_DISTRICT ? '' : String(value ?? '');

// "Through district" is only known for the saved district.
const districtUnchanged = computed(
  () => (entityData.value?.salesDistrictId || '') === savedDistrictId.value,
);
const throughDistrictReps = computed(() =>
  districtUnchanged.value ? companySalesReps.value.throughDistrict : [],
);

const salesRepsDescription = computed(() => {
  const reps = throughDistrictReps.value;
  if (!reps.length || !savedDistrict.value) {
    return t('customers.sales_reps_description');
  }
  return t('customers.sales_reps_through_district', {
    district: savedDistrict.value.name,
    reps: reps.map(salesRepLabel).join(', '),
  });
});

// =====================================================================================
// BUYERS MANAGEMENT
// =====================================================================================
// Intent: Manage the list of buyer contacts associated with this company.
// Includes table column setup, edit panel state, and buyer data transformations.
// Buyer CRUD operations happen via the side panel component (CompanyBuyerPanel).
const buyers = ref<CompanyBuyer[]>([]);
const buyersList = ref<CompanyBuyerList[]>([]);
const buyerPanelOpen = ref(false);
const buyerToEdit = ref<CompanyBuyerUpdate | undefined>();
const buyerPanelMode = ref<'edit' | 'add'>('add');
const columnOptions: ColumnOptions<CompanyBuyerList> = {
  columnTypes: {
    restrictToDedicatedPriceLists: 'default',
    priceLists: 'tooltip',
  },
  columnTitles: {
    _id: t('person.email'),
    active: t('status'),
    restrictToDedicatedPriceLists: t(
      'customers.product_access_restricted_label',
    ),
  },
  excludeColumns: ['accountId'],
  sortable: false,
};
const { getColumns, addActionsColumn, orderAndFilterColumns } =
  useColumns<CompanyBuyerList>();

// Use computed for reactive columns
const buyerColumns = computed(() => {
  if (buyersList.value.length === 0) return [];

  let columns = getColumns(buyersList.value, columnOptions);

  columns = orderAndFilterColumns(columns, [
    'firstName',
    'lastName',
    '_id',
    'phone',
    'priceLists',
    'restrictToDedicatedPriceLists',
    'active',
  ]);

  addActionsColumn(
    columns,
    {
      onEdit: (entity: CompanyBuyerList) => {
        buyerToEdit.value = buyers.value
          .map((buyer) => ({
            ...buyer,
            priceLists: buyer.priceLists?.map((pl) => pl._id) || [],
          }))
          .find((buyer) => buyer._id === entity._id);
        buyerPanelOpen.value = true;
        buyerPanelMode.value = 'edit';
      },
    },
    'edit',
  );
  return columns;
});

watch(buyerPanelOpen, async (open) => {
  if (!open) {
    buyerToEdit.value = undefined;
    buyerPanelMode.value = 'add';
    await refreshEntityData.value();
  }
});

// =====================================================================================
// PRICELISTS MANAGEMENT
// =====================================================================================
// Intent: Manage the association of price lists to this company.
// addedPriceLists holds the connected lists (shared, or owned by another account)
// and syncs to entityDataUpdate.priceLists; the company's own account lists are
// kept apart in ownAccountPriceLists. Fetches all shared lists for the selector.

const { productApi } = useGeinsRepository();
const addedPriceLists = ref<CustomerPriceList[]>([]);
const ownAccountPriceLists = ref<CustomerPriceList[]>([]);
const addedPriceListsIds = computed(() => {
  return addedPriceLists.value.map((pl) => pl._id);
});
const allPriceLists = ref<CustomerPriceList[]>([]);

const {
  getColumns: getPriceListColumns,
  addActionsColumn: addPriceListActionsColumn,
} = useColumns<CustomerPriceList>();

const columnOptionsPriceLists: ColumnOptions<CustomerPriceList> = {
  columnTypes: {
    name: 'link',
  },
  linkColumns: {
    name: {
      entityKey: 'price_list',
      idField: '_id',
    },
  },
  columnTitles: {
    productCount: t('product', 2),
  },
  includeColumns: ['_id', 'name', 'currency', 'productCount', 'active'],
  sortable: false,
};

// Use computed for reactive columns
const priceListColumns = computed(() => {
  if (addedPriceLists.value.length === 0) return [];

  const columns = getPriceListColumns(
    addedPriceLists.value,
    columnOptionsPriceLists,
  );

  addPriceListActionsColumn(
    columns,
    {
      onDelete: (entity: CustomerPriceList) => {
        removePriceList(entity._id);
      },
    },
    'delete',
  );
  return columns;
});

// SET COLUMN VISIBILITY STATE
const { getVisibilityState } = useTable<CustomerPriceList>();
const hiddenColumns: StringKeyOf<CustomerPriceList>[] = ['_id'];
const visibilityState = getVisibilityState(hiddenColumns);

const addPriceList = async (id: string) => {
  const priceList = allPriceLists.value.find((pl) => pl._id === id);
  if (priceList && !addedPriceListsIds.value.includes(priceList._id)) {
    addedPriceLists.value = [
      ...addedPriceLists.value,
      {
        ...priceList,
      },
    ];
  }
};

const removePriceList = (id: string) => {
  const index = addedPriceListsIds.value.indexOf(id);
  if (index !== -1) {
    addedPriceLists.value = addedPriceLists.value.filter((pl) => pl._id !== id);
  }
};

watch(addedPriceLists, (newPriceLists) => {
  if (newPriceLists.length > 0) {
    entityDataUpdate.value.priceLists = newPriceLists.map((pl) => pl._id);
  } else {
    entityDataUpdate.value.priceLists = [];
  }
});

if (!createMode.value) {
  const { data, error } = await useAsyncData<ProductPriceList[]>(
    'company-price-lists',
    () => productApi.priceList.list(),
  );

  if (!data.value || error.value) {
    geinsLogError(
      `${t('failed_to_fetch_entity', { entityKey: 'price_list' }, 2)}`,
      error.value,
    );
  } else {
    allPriceLists.value = data.value;
  }
}

// The list endpoint never returns account lists, so a buyer's assigned
// account lists are added to the options or their chips would show raw ids.
const buyerPriceListOptions = computed<CustomerPriceList[]>(() => {
  const assigned =
    buyers.value.find((buyer) => buyer._id === buyerToEdit.value?._id)
      ?.priceLists ?? [];
  const missing = assigned.filter(
    (pl) => !allPriceLists.value.some((option) => option._id === pl._id),
  );
  return [...allPriceLists.value, ...missing];
});

// =====================================================================================
// COMPANY SET PRICES
// =====================================================================================
// Intent: The company's own account price lists (one per channel and currency), held by
// useCompanyPriceLists and shown as a table. Each row opens a sub-page of the Pricing tab
// with that list's CompanyPriceListEditor: editable for a Studio-managed list, read-only
// for an ERP import's (`readOnly`). "Save company" saves them (saveCompanyPriceLists).

const companyPriceListRows = computed<CompanyPriceListRow[]>(() =>
  visibleCompanyPriceLists.value.map((entry) => ({
    key: entry.key,
    channel: accountStore.getChannelNameById(entry.channel),
    currency: entry.currency,
    productCount: entry.productCount,
    active: entry.active,
    readOnly: entry.readOnly,
    source: entry.saved
      ? formatSalesSource(getPriceListSource(entry.saved))
      : '',
    draft: !entry.saved,
  })),
);

const setCompanyPriceListActive = (key: string, active: boolean) => {
  const entry = companyPriceLists.value.find((e) => e.key === key);
  if (entry && !entry.readOnly) entry.active = active;
};

const {
  getColumns: getCompanyPriceListColumns,
  extendColumns: extendCompanyPriceListColumns,
  getBasicHeaderStyle: getCompanyPriceListHeaderStyle,
  getBasicCellStyle: getCompanyPriceListCellStyle,
} = useColumns<CompanyPriceListRow>();

// Channel and currency share a cell, and an ERP list's switch gets a lock, so
// both are built here rather than by getColumns. Their headers match getColumns'
// unsortable one, which pads tighter than the basic header style.
const companyPriceListHeader =
  (title: string) =>
  ({ table }: { table: Table<CompanyPriceListRow> }) =>
    h(
      'div',
      { class: cn(getCompanyPriceListHeaderStyle(table), 'px-3 sm:px-3') },
      title,
    );

// Fixed widths for every column but the channel, which takes the spare width.
// Without a size a hand-built column gets TanStack's 150px, and a getColumns
// one none, so the browser would hand the spare width to Products.
const fixedCompanyPriceListColumnSize = (size: number) => ({
  size,
  minSize: size,
  maxSize: size,
});

const companyPriceListColumns = computed(() => {
  const channelColumn: ColumnDef<CompanyPriceListRow> = {
    id: 'channel',
    ...fixedCompanyPriceListColumnSize(0),
    header: companyPriceListHeader(t('channel_and_currency')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getCompanyPriceListCellStyle(table) },
        h('div', { class: 'min-w-0 truncate leading-tight' }, [
          h('span', row.original.channel),
          h(
            'span',
            { class: 'text-muted-foreground' },
            ` · ${row.original.currency}`,
          ),
          row.original.readOnly &&
            !row.original.active &&
            h(
              'span',
              { class: 'text-muted-foreground mt-0.5 block text-[11px]' },
              t('customers.inactive_in_external_system'),
            ),
        ]),
      ),
  };
  const columns = [
    channelColumn,
    ...getCompanyPriceListColumns(companyPriceListRows.value, {
      includeColumns: ['productCount'],
      columnTitles: { productCount: t('product', 2) },
      columnSizes: { productCount: 120 },
      sortable: false,
    }),
  ];
  extendCompanyPriceListColumns(columns, {
    id: 'active',
    ...fixedCompanyPriceListColumnSize(110),
    header: companyPriceListHeader(t('active')),
    cell: ({ table, row }) =>
      h('div', { class: cn(getCompanyPriceListCellStyle(table), 'gap-3') }, [
        h(TableCellSwitch, {
          value: row.original.active,
          disabled: row.original.readOnly,
          onChange: (value: boolean) =>
            setCompanyPriceListActive(row.original.key, value),
        }),
        row.original.readOnly &&
          h(TooltipProvider, { delayDuration: 100 }, () =>
            h(Tooltip, null, () => [
              h(TooltipTrigger, { asChild: true }, () =>
                h(
                  'span',
                  { tabindex: 0, class: 'inline-flex' },
                  h(LucideLock, { class: 'text-muted-foreground size-4' }),
                ),
              ),
              h(TooltipContent, null, () =>
                row.original.source
                  ? t('managed_externally_in', { source: row.original.source })
                  : t('managed_externally'),
              ),
            ]),
          ),
      ]),
  });
  return extendCompanyPriceListColumns(columns, {
    id: 'actions',
    // "Manage prices" and the X (~164px) plus the cell's padding; the prototype's
    // 168px held "Manage prices" alone.
    ...fixedCompanyPriceListColumnSize(200),
    enableHiding: false,
    enableSorting: false,
    cell: ({ table, row }) =>
      h(
        'div',
        { class: cn(getCompanyPriceListCellStyle(table), 'justify-end') },
        row.original.readOnly
          ? h(
              ButtonIcon,
              {
                icon: 'Eye',
                variant: 'secondary',
                size: 'sm',
                onClick: () => openCompanyPriceList(row.original.key),
              },
              () => t('customers.view_prices'),
            )
          : h(ButtonGroup, null, () => [
              h(
                ButtonIcon,
                {
                  icon: 'SquarePen',
                  variant: 'secondary',
                  size: 'sm',
                  onClick: () => openCompanyPriceList(row.original.key),
                },
                () => t('customers.manage_prices'),
              ),
              h(TooltipProvider, { delayDuration: 100 }, () =>
                h(Tooltip, null, () => [
                  h(TooltipTrigger, { asChild: true }, () =>
                    h(
                      Button,
                      {
                        variant: 'secondary',
                        size: 'sm',
                        class: 'w-8 px-0',
                        'aria-label': deleteCompanyPriceListLabel.value,
                        onClick: () => deleteCompanyPriceList(row.original),
                      },
                      () => h(LucideX, { class: 'size-3.5' }),
                    ),
                  ),
                  h(
                    TooltipContent,
                    null,
                    () => deleteCompanyPriceListLabel.value,
                  ),
                ]),
              ),
            ]),
      ),
  });
});

// "Add company price list" offers the company's free slots in its saved
// channels, and a shared list to start from; Continue adds a draft that "Save
// company" creates.
const addCompanyPriceListOpen = ref(false);
const addCompanyPriceListLoading = ref(false);
const addCompanyPriceListError = ref(false);
// Bumped by each Continue and each open or close, so a source that loads after
// a cancel (or a newer Continue) is dropped.
let addCompanyPriceListRequest = 0;
watch(addCompanyPriceListOpen, () => {
  addCompanyPriceListRequest++;
  addCompanyPriceListLoading.value = false;
  addCompanyPriceListError.value = false;
});
// The card header and the table's empty state show the same button.
const [DefineAddCompanyPriceList, ReuseAddCompanyPriceList] =
  createReusableTemplate<{ variant?: ButtonVariants['variant'] }>();
const companyPriceListSlots = computed(() =>
  getFreeCompanyPriceListSlots(
    entityData.value.channels ?? [],
    (channel) => accountStore.getCurrenciesByChannelId(channel),
    visibleCompanyPriceLists.value,
  ),
);
const addCompanyPriceList = async (
  slot: Pick<CompanyPriceListEntry, 'channel' | 'currency'>,
  sourceId?: string,
) => {
  const request = ++addCompanyPriceListRequest;
  const current = () => request === addCompanyPriceListRequest;
  addCompanyPriceListError.value = false;
  addCompanyPriceListLoading.value = !!sourceId;
  try {
    const start = sourceId
      ? await loadCompanyPriceListSource(sourceId)
      : undefined;
    if (!current()) return;
    addCompanyPriceListOpen.value = false;
    openCompanyPriceList(addCompanyPriceListDraft(slot, start));
  } catch (error) {
    geinsLogError('error loading the price list to start from:', error);
    if (current()) addCompanyPriceListError.value = true;
  } finally {
    if (current()) addCompanyPriceListLoading.value = false;
  }
};

// Removing a draft is local; one with edited prices asks first, since they'd be lost.
const removingCompanyPriceListKey = ref<string>();
const removeCompanyPriceListDialogOpen = ref(false);
const requestRemoveCompanyPriceListDraft = (key: string) => {
  const entry = companyPriceLists.value.find((e) => e.key === key);
  if (!entry?.contentDirty) return removeCompanyPriceListDraft(key);
  removingCompanyPriceListKey.value = key;
  removeCompanyPriceListDialogOpen.value = true;
};
const confirmRemoveCompanyPriceListDraft = () => {
  if (removingCompanyPriceListKey.value) {
    removeCompanyPriceListDraft(removingCompanyPriceListKey.value);
  }
  removeCompanyPriceListDialogOpen.value = false;
};
// The row's X: a draft goes now; a saved list is hidden until "Save company"
// deletes it, so leaving without saving brings it back.
const deleteCompanyPriceListLabel = computed(() =>
  t('delete_entity', { entityKey: 'company_price_list' }),
);
const deleteCompanyPriceList = (row: CompanyPriceListRow) => {
  if (row.draft) requestRemoveCompanyPriceListDraft(row.key);
  else markCompanyPriceListForDeletion(row.key);
};

// Sub-pages: an opened list's editor replaces the tables, with the list in the
// URL (`?tab=2&price-list=`). It stays mounted, so its edits survive going back.
const {
  activeKey: activeCompanyPriceListKey,
  openedEntries: openedCompanyPriceLists,
  open: openCompanyPriceList,
  close: closeCompanyPriceList,
} = useSubPage({
  param: 'price-list',
  tab: 2,
  entries: visibleCompanyPriceLists,
  loaded: companyPriceListsLoaded,
});

interface CompanyPriceEditorHandle {
  afterSave: (saved: ProductPriceList) => Promise<void>;
}
const isCompanyPriceEditor = (el: unknown): el is CompanyPriceEditorHandle =>
  typeof el === 'object' && el !== null && 'afterSave' in el;
const companyPriceEditors = new Map<string, CompanyPriceEditorHandle>();
const setCompanyPriceEditor = (key: string) => (el: unknown) => {
  if (isCompanyPriceEditor(el)) companyPriceEditors.set(key, el);
  else companyPriceEditors.delete(key);
};

// The saved company, so typing an `externalId` doesn't flip the card mid-edit.
const erpControlledCompany = computed(() =>
  isErpControlledCompany(entityData.value),
);
// Buyers restricted to their own lists never get the company's lists.
const restrictedBuyerCount = computed(
  () =>
    buyers.value.filter((buyer) => buyer.restrictToDedicatedPriceLists).length,
);
const showRestrictedBuyersNote = computed(
  () =>
    restrictedBuyerCount.value > 0 &&
    visibleCompanyPriceLists.value.some((entry) => entry.active),
);

// =====================================================================================
// ORDERS MANAGEMENT
// =====================================================================================
// Intent: Fetch and display orders for this company in a read-only tab.
// Delegates to useCompanyOrders composable for data fetching and column definitions.

const { ordersList, ordersLoading, ordersError, orderColumns, fetchOrders } =
  useCompanyOrders();

const loadOrders = () =>
  fetchOrders(
    {
      include: [
        {
          selections: [
            {
              condition: SelectorCondition.And,
              wholesaleAccountIds: [entityId.value],
            },
          ],
        },
      ],
    },
    { fields: ['pricelists', 'itemcount'] },
    // Account lists are missing from allPriceLists; add the company's for names.
    [
      ...allPriceLists.value,
      ...addedPriceLists.value,
      ...ownAccountPriceLists.value,
    ],
    undefined,
    buyers.value,
  );

// =====================================================================================
// ADDRESS MANAGEMENT
// =====================================================================================
// Intent: CRUD operations for billing and shipping addresses within this company.
// Addresses are stored in entityDataUpdate.addresses and synced on save.
// Shipping address is optional and can be added/removed independently.
const deleteAddressDialogOpen = ref(false);
const deletingAddressId = ref<string>('');

const openAddressDeleteDialog = async (addressId: string) => {
  deletingAddressId.value = addressId;
  await nextTick();
  deleteAddressDialogOpen.value = true;
};

const confirmAddressDelete = async () => {
  deleting.value = true;
  entityDataUpdate.value.addresses = removeCompanyAddress(
    entityDataUpdate.value.addresses ?? [],
    deletingAddressId.value,
  );
  showAddresses(entityDataUpdate.value.addresses);

  toast({
    title: t('entity_deleted', { entityKey: 'shipping_address' }),
    variant: 'positive',
  });

  deleting.value = false;
  deleteAddressDialogOpen.value = false;
};

// Without a saved billing address, the empty one is listed so it can be filled in.
const billingAddresses = computed<AddressUpdate[]>(() => {
  const billing = (entityDataUpdate.value.addresses ?? []).filter((address) =>
    address.addressType?.includes('billing'),
  );
  return billing.length ? billing : [billingAddress.value];
});
const shippingAddresses = computed<AddressUpdate[]>(() =>
  (entityDataUpdate.value.addresses ?? []).filter(
    (address) => address.addressType === 'shipping',
  ),
);

const [DefineAddressRow, ReuseAddressRow] = createReusableTemplate<{
  address: AddressUpdate;
}>();

const saveAddress = (address: AddressUpdate) => {
  entityDataUpdate.value.addresses = upsertCompanyAddress(
    entityDataUpdate.value.addresses ?? [],
    address,
  );
};

// =====================================================================================
// STEP ACTIONS & CUSTOM HANDLERS
// =====================================================================================
// Intent: Page-specific action handlers for create/update workflows.
// These orchestrate validation, form resets, and entity persistence.
// Each handler validates relevant steps before proceeding.
const saveCompanyDetails = async () => {
  const stepValid = await validateSteps([1]);

  if (stepValid) {
    validateOnChange.value = false;
    form?.resetForm();
    form?.setValues({
      details: {
        ...entityDataCreate.value,
        tags: companyGroups.value,
      },
      addresses: {
        billing: {
          company: entityDataCreate.value.name,
        },
      },
    });

    nextStep();
    createDisabled.value = false;
  } else {
    validateOnChange.value = true;
  }
};

const handleCreateCompany = async () => {
  await createEntity(
    async () => {
      const stepsValid = await validateSteps([1, 2]);
      if (!stepsValid) {
        validateOnChange.value = true;
        return false;
      }
      validateOnChange.value = false;
      return true;
    },
    { fields: ['all'] },
  );
};

const handleUpdateCompany = async () => {
  // Validate before the company list saves, so an invalid form saves nothing.
  const stepsValid = await validateSteps([1]);
  if (!stepsValid) {
    validateOnChange.value = true;
    return;
  }
  validateOnChange.value = false;
  // The company's lists and rep grants save first; the company reload
  // (`fields: all`) then brings them back with the coverage. A failure stops
  // here, so the company stays unsaved.
  loading.value = true;
  const listsSaved = await saveCompanyPriceLists();
  // While reps load, `direct` can be ahead of the disabled field, and the diff
  // would take the company from every rep the field doesn't show yet.
  const repsSaved =
    listsSaved &&
    (salesLoading.value ||
      (await saveSalesReps(
        companySalesReps.value.direct,
        form.values.details?.salesReps ?? [],
      )));
  loading.value = false;
  if (!repsSaved) {
    // Some grants may have gone through: re-read them so the next save diffs from the server.
    if (listsSaved) await loadCompanySales();
    return;
  }
  try {
    await updateEntity(undefined, { fields: ['all'] });
  } catch (error) {
    await loadCompanySales();
    throw error;
  }
};

// =====================================================================================
// DELETE FUNCTIONALITY
// =====================================================================================
// Intent: Delete confirmation dialog wired to useDeleteDialog composable.
// Redirects to the list page after successful deletion.
const { deleteDialogOpen, deleting, openDeleteDialog, confirmDelete } =
  useDeleteDialog(deleteEntity, entityListUrl);

// =====================================================================================
// VAT WARNING
// =====================================================================================
// Intent: A hint, never a block: an export customer's number is never in VIES.
const showViesWarning = computed(
  () =>
    !!entityDataUpdate.value.exVat &&
    vatInvalid.value &&
    entityDataUpdate.value.vatNumber === vatNumberValidated.value,
);

// =====================================================================================
// SUMMARY DATA
// =====================================================================================
// Intent: Computed data items displayed in the sidebar summary panel (ContentEditSummary).
// Builds DataItem arrays from entity state for quick-glance information across tabs.
const summary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];
  if (!createMode.value) {
    dataList.push({
      label: t('entity_id', { entityKey }),
      value: String(entityDataUpdate.value?._id),
      displayType: DataItemDisplayType.Copy,
    });
  }
  if (entityData.value?.name) {
    dataList.push({
      label: t('entity_name', { entityKey }),
      value: entityData.value.name,
    });
  }
  if (entityData.value?.channels?.length) {
    dataList.push({
      label: t('channel', 2),
      value: entityData.value.channels,
      names: entityData.value.channels.map((id: string) =>
        accountStore.getChannelNameById(id),
      ),
      displayType: DataItemDisplayType.Array,
      entityKey: 'channel',
    });
  }
  if (companyGroups.value.length) {
    dataList.push({
      label: t('customers.company_groups'),
      value: companyGroups.value,
      names: companyGroups.value,
      displayType: DataItemDisplayType.Array,
      entityKey: 'company_group',
    });
  }
  return dataList;
});

// District and direct reps follow the form, like the rows above; "Through
// district" is only known once the district is saved.
const salesSummary = computed<DataItem[]>(() => {
  const districtId = entityData.value?.salesDistrictId || '';
  const district = districts.value.find((d) => d._id === districtId);
  const repIds = entityData.value?.salesReps ?? [];
  const repNames = salesReps.value
    .filter((rep) => repIds.includes(rep._id))
    .map((rep) => rep.displayName);
  const dataList: DataItem[] = [
    { label: t('district'), value: district?.name || t('none') },
    repNames.length
      ? {
          label: t('sales_rep', 2),
          value: repNames,
          names: repNames,
          displayType: DataItemDisplayType.Array,
          entityKey: 'sales_rep',
        }
      : { label: t('sales_rep', 2), value: t('none') },
  ];
  const throughNames = throughDistrictReps.value.map((rep) => rep.displayName);
  if (throughNames.length) {
    dataList.push({
      label: t('customers.through_district'),
      value: throughNames,
      names: throughNames,
      displayType: DataItemDisplayType.Array,
      entityKey: 'sales_rep',
    });
  }
  if (salesOrganization.value) {
    dataList.push({
      label: t('customers.sells_for_us'),
      value: salesOrganization.value.name,
      displayType: DataItemDisplayType.Link,
      href: entityEditUrl('sales_organisation', salesOrganization.value._id),
      target: '_blank',
    });
  }
  return dataList;
});

const settingsSummary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];
  dataList.push({
    label: t('customers.vat'),
    value: entityData.value?.exVat
      ? t('customers.vat_not_charged')
      : t('customers.vat_charged'),
  });
  dataList.push({
    label: t('customers.product_access'),
    value: entityData.value?.limitedProductAccess
      ? t('customers.product_access_restricted')
      : t('customers.product_access_all'),
  });

  return dataList;
});

const pricingSummary = computed<DataItem[]>(() => {
  const priceListIds = entityData.value?.priceLists;
  if (!priceListIds?.length) return [];
  return [
    {
      label: t('price_list', 2),
      value: priceListIds,
      names: priceListIds.map((id: string) =>
        getEntityNameById(id, addedPriceLists.value),
      ),
      entityKey: 'price_list',
      displayType: DataItemDisplayType.Array,
    },
  ];
});

const otherSummary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];
  if (entityData.value?.buyers?.length) {
    dataList.push({
      label: t('buyer', 2),
      value: entityData.value.buyers,
      names: entityData.value.buyers.map((buyer: CompanyBuyer) =>
        fullName(buyer),
      ),
      entityKey: 'buyer',
      displayType: DataItemDisplayType.Array,
    });
  }
  if (ordersList.value.length) {
    dataList.push({
      label: t('order', 2),
      value: t('nr_of_entity', {
        count: ordersList.value.length,
        entityKey: 'order',
      }),
    });
  }
  return dataList;
});

const { summaryProps } = useEntityEditSummary({
  createMode,
  formTouched,
  summary,
  settingsSummary,
  entityKey,
  entityLiveStatus,
});

// =====================================================================================
// DATA LOADING FOR EDIT MODE
// =====================================================================================
// Intent: Initial data fetch when editing an existing entity (not in create mode).
// Uses useAsyncData for SSR-compatible fetching, then parseAndSaveData to hydrate form state.
// onMounted watchers depend on loaded data — keep watcher setup inside onMounted.
if (!createMode.value) {
  const { data, error, refresh } = await useAsyncData<CustomerCompany>(
    entityFetchKey.value,
    () => customerApi.company.get(entityId.value, { fields: ['all'] }),
  );

  refreshEntityData.value = refresh;

  onMounted(async () => {
    const company = handleFetchResult<CustomerCompany>(error.value, data.value);

    // Parse and save initial data
    await parseAndSaveData(company);
    await nextTick();

    // Watch for data updates
    watch(data, async (newData) => {
      if (newData) {
        await parseAndSaveData(newData);
        await nextTick();
      }
    });

    const tagsData = ref<string[] | null>(null);

    try {
      tagsData.value = await customerApi.company.tags.get();
    } catch (e) {
      geinsLogError('error fetching tags:', e);
    }

    if (tagsData.value) {
      const extractedTags = extractCompanyGroupsFromTags(tagsData.value);
      companyTags.value = extractedTags.map((tag) => ({
        _id: tag,
        name: tag,
      }));
    }

    await loadOrders();
  });
} else {
  // The create form has the District select too; reps and coverage need an id.
  onMounted(() => loadDistricts());
}
</script>

<template>
  <DialogUnsavedChanges
    v-model:open="unsavedChangesDialogOpen"
    :entity-key="entityKey"
    :loading="loading"
    @confirm="confirmLeave"
  />
  <CompanyPriceListAddDialog
    v-model:open="addCompanyPriceListOpen"
    :slots="companyPriceListSlots"
    :sources="allPriceLists"
    :loading="addCompanyPriceListLoading"
    :error="addCompanyPriceListError"
    @add="addCompanyPriceList"
  />
  <AlertDialog v-model:open="removeCompanyPriceListDialogOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ $t('remove_entity', { entityKey: 'company_price_list' }) }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{ $t('customers.remove_company_price_list_description') }}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ $t('cancel') }}</AlertDialogCancel>
        <Button @click="confirmRemoveCompanyPriceListDraft">
          {{ $t('remove') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  <DialogDelete
    v-model:open="deleteDialogOpen"
    :entity-key="entityKey"
    :loading="deleting"
    @confirm="confirmDelete"
  />
  <DialogDelete
    v-model:open="deleteAddressDialogOpen"
    entity-key="shipping_address"
    :loading="deleting"
    @confirm="confirmAddressDelete"
  />

  <ContentEditWrap>
    <template #header>
      <ContentHeader :title="entityPageTitle" :entity-key="entityKey">
        <ContentActionBar>
          <ButtonIcon
            v-if="!createMode"
            icon="save"
            :loading="loading"
            :disabled="!hasUnsavedChanges || loading"
            @click="handleUpdateCompany"
          >
            {{ $t('save_entity', { entityKey }) }}
          </ButtonIcon>
          <DropdownMenu v-if="!createMode">
            <DropdownMenuTrigger as-child>
              <Button size="icon" variant="secondary">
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
              <DropdownMenuItem v-if="canStartSalesOrganization" as-child>
                <NuxtLink
                  :to="{
                    path: entityNewUrl('sales_organisation'),
                    query: { company: entityId },
                  }"
                >
                  <LucidePlus class="mr-2 size-4" />
                  <span>{{ $t('sales_organisations.new_for_company') }}</span>
                </NuxtLink>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @click="openDeleteDialog">
                <LucideTrash class="mr-2 size-4" />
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
    <form @submit.prevent>
      <ContentEditMain :show-sidebar="showSidebar">
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 0"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              :create-mode="createMode"
              :step="1"
              :total-steps="totalCreateSteps"
              :current-step="currentStep"
              :step-valid="formValid"
              :title="$t('customers.company_details')"
              @next="saveCompanyDetails"
            >
              <FormGridWrap>
                <FormGrid design="1+1+1">
                  <FormField v-slot="{ componentField }" name="details.name">
                    <FormItem>
                      <FormLabel>
                        {{ $t('entity_name', { entityKey }) }}
                      </FormLabel>
                      <FormControl>
                        <Input v-bind="componentField" type="text" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                  <FormField
                    v-slot="{ componentField }"
                    name="details.vatNumber"
                  >
                    <FormItem>
                      <FormLabel>{{ $t('customers.vat_number') }}</FormLabel>
                      <FormControl>
                        <Input
                          v-bind="componentField"
                          type="text"
                          :loading="vatValidating"
                        >
                          <template #icon>
                            <TooltipProvider
                              v-if="hasValidatedVat"
                              :delay-duration="100"
                            >
                              <Tooltip>
                                <TooltipTrigger>
                                  <LucideCircleCheck
                                    v-if="vatValid"
                                    class="text-positive size-5"
                                  />
                                  <LucideInfo
                                    v-else
                                    class="text-warning size-5"
                                  />
                                </TooltipTrigger>
                                <TooltipContent>
                                  <i18n-t
                                    class="block max-w-75"
                                    :keypath="
                                      vatValid
                                        ? 'customers.vat_veis_valid'
                                        : 'customers.vat_veis_invalid'
                                    "
                                    tag="span"
                                    scope="global"
                                  >
                                    <template #veis>
                                      <a
                                        class="underline underline-offset-2"
                                        href="https://ec.europa.eu/taxation_customs/vies/#/vat-validation"
                                        target="_blank"
                                      >
                                        {{ $t('customers.veis') }}
                                      </a>
                                    </template>
                                  </i18n-t>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </template>
                        </Input>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                  <FormField
                    v-slot="{ componentField }"
                    name="details.externalId"
                  >
                    <FormItem>
                      <FormLabel :optional="true">
                        {{ $t('customers.external_id') }}
                      </FormLabel>
                      <FormControl>
                        <Input v-bind="componentField" type="text" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid design="1">
                  <!-- Not v-bind="componentField": its native onChange would
                       store the Select's raw `none` value. -->
                  <FormField
                    v-slot="{ componentField }"
                    name="details.salesDistrictId"
                  >
                    <FormItem>
                      <FormLabel :optional="true">
                        {{ $t('district') }}
                      </FormLabel>
                      <FormControl>
                        <Select
                          :model-value="
                            componentField.modelValue || NO_DISTRICT
                          "
                          :disabled="salesLoading || districtLocked"
                          @update:model-value="
                            componentField['onUpdate:modelValue']?.(
                              toDistrictId($event),
                            )
                          "
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem :value="NO_DISTRICT">
                              {{ $t('no_entity', { entityKey: 'district' }) }}
                            </SelectItem>
                            <SelectItem
                              v-for="district in districtOptions"
                              :key="district._id"
                              :value="district._id"
                              :disabled="districtDisabled(district)"
                            >
                              {{ district.name }}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </FormControl>
                      <FormDescription>
                        {{
                          districtPlacement?.readOnly
                            ? $t('customers.district_read_only', {
                                source: formatSalesSource(
                                  districtPlacement.source,
                                ),
                              })
                            : $t('customers.district_description')
                        }}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid v-if="!createMode" design="1">
                  <FormField
                    v-slot="{ componentField }"
                    name="details.salesReps"
                  >
                    <FormItem>
                      <FormLabel :optional="true">
                        {{ $t('sales_rep', 2) }}
                      </FormLabel>
                      <FormControl>
                        <FormInputTagsSearch
                          :model-value="componentField.modelValue"
                          entity-key="sales_rep"
                          :data-set="salesRepOptions"
                          :locked-ids="companySalesReps.locked"
                          :disabled="salesLoading"
                          @update:model-value="
                            componentField['onUpdate:modelValue']
                          "
                        />
                      </FormControl>
                      <FormDescription>
                        {{ salesRepsDescription }}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid design="1">
                  <FormField
                    v-slot="{ componentField }"
                    name="details.channels"
                  >
                    <FormItem>
                      <FormLabel>{{ $t('channel', 2) }}</FormLabel>
                      <FormControl>
                        <FormInputChannels
                          :model-value="componentField.modelValue"
                          @update:model-value="
                            componentField['onUpdate:modelValue']
                          "
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid v-if="!createMode" design="1">
                  <FormField v-slot="{ componentField }" name="details.tags">
                    <FormItem>
                      <FormLabel :optional="true">
                        {{ $t('customers.company_groups') }}
                      </FormLabel>
                      <FormControl>
                        <FormInputTagsSearch
                          :model-value="componentField.modelValue"
                          entity-key="company_group"
                          :data-set="companyTags"
                          :allow-custom-tags="true"
                          @update:model-value="
                            componentField['onUpdate:modelValue']
                          "
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
              </FormGridWrap>
            </ContentEditCard>
            <CompanySalesOrganizationCard
              v-if="!createMode && salesOrganization"
              :organization="salesOrganization"
              :sales-rep-count="salesOrganizationRepCount"
            />
            <ContentEditCard
              :create-mode="createMode"
              :step="2"
              :total-steps="totalCreateSteps"
              :current-step="currentStep"
              :title="$t('customers.billing_shipping_addresses')"
              @previous="previousStep"
            >
              <DefineAddressRow v-slot="{ address }">
                <div
                  class="mt-4 flex items-center justify-between gap-4 border-t pt-4"
                >
                  <ContentAddressDisplay :address="address" />
                  <div class="flex items-center gap-3">
                    <ContentTextTooltip v-if="address.readOnly">
                      <LucideLock class="text-muted-foreground size-4" />
                      <span class="sr-only">
                        {{ $t('managed_externally') }}
                      </span>
                      <template #tooltip>
                        {{ $t('managed_externally') }}
                      </template>
                    </ContentTextTooltip>
                    <ContentEditAddressPanel
                      :address="address"
                      @save="saveAddress"
                      @delete="openAddressDeleteDialog"
                    >
                      <Button variant="outline" size="sm">
                        {{ $t('edit') }}
                      </Button>
                    </ContentEditAddressPanel>
                  </div>
                </div>
              </DefineAddressRow>
              <Tabs default-value="billing">
                <TabsList>
                  <TabsTrigger value="billing">
                    {{ $t('billing_address') }}
                  </TabsTrigger>
                  <TabsTrigger value="shipping">
                    {{ $t('shipping_address') }}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="billing">
                  <ReuseAddressRow
                    v-for="address in billingAddresses"
                    :key="address._id"
                    :address="address"
                  />
                </TabsContent>
                <TabsContent value="shipping">
                  <div
                    v-if="!shippingAddresses.length"
                    v-auto-animate
                    class="mt-4 border-t pt-4"
                  >
                    <ContentSwitch
                      :checked="!addShippingAddress"
                      :label="$t('customers.same_as_billing')"
                      :description="$t('customers.use_billing_as_shipping')"
                      @update:checked="addShippingAddress = !$event"
                    />
                    <ContentEditAddressPanel
                      v-if="addShippingAddress"
                      :address="shippingAddress"
                      @save="saveAddress"
                      @delete="openAddressDeleteDialog"
                    >
                      <Button class="mt-4" variant="outline">
                        {{
                          $t('add_entity', { entityKey: 'shipping_address' })
                        }}
                      </Button>
                    </ContentEditAddressPanel>
                  </div>
                  <ReuseAddressRow
                    v-for="address in shippingAddresses"
                    :key="address._id"
                    :address="address"
                  />
                </TabsContent>
              </Tabs>

              <template #create>
                <ContentAddressForm
                  form-input-prefix="addresses"
                  address-type="billing"
                />
                <FormGridWrap>
                  <ContentCardHeader
                    size="md"
                    heading-level="h3"
                    :title="$t('shipping_address')"
                  />
                  <ContentSwitch
                    v-model:checked="addShippingAddress"
                    :label="$t('customers.add_different_shipping')"
                    :description="$t('customers.activate_different_shipping')"
                  >
                    <ContentAddressForm
                      form-input-prefix="addresses"
                      address-type="shipping"
                    />
                  </ContentSwitch>
                </FormGridWrap>
              </template>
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
                :disabled="createDisabled"
                @click="handleCreateCompany"
              >
                {{ $t('create_entity', { entityKey }) }}
              </Button>
            </div>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 1"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              v-if="currentTab === 1"
              :create-mode="createMode"
              :title="$t('buyer', 2)"
              :description="$t('customers.buyers_description')"
            >
              <template #header-action>
                <CompanyBuyerPanel
                  v-model:open="buyerPanelOpen"
                  :mode="buyerPanelMode"
                  :buyer="buyerToEdit"
                  :company-id="entityDataUpdate?._id || ''"
                  :company-name="entityDataUpdate.name || ''"
                  :price-lists="buyerPriceListOptions"
                >
                  <ButtonIcon
                    v-if="!createMode"
                    icon="new"
                    variant="outline"
                    size="sm"
                  >
                    {{ $t('add_entity', { entityKey: 'buyer' }) }}
                  </ButtonIcon>
                </CompanyBuyerPanel>
              </template>
              <div>
                <TableView
                  :mode="TableMode.Simple"
                  entity-key="buyer"
                  :columns="buyerColumns"
                  :data="buyersList"
                  :empty-icon="LucideUser"
                  :pinned-state="
                    viewport.isGreaterThan('xs') ? null : undefined
                  "
                />
              </div>
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 2"
            :key="`tab-${currentTab}`"
          >
            <div
              v-show="!activeCompanyPriceListKey"
              class="flex flex-col gap-4"
            >
              <ContentEditCard
                :create-mode="createMode"
                :title="$t('customers.connected_price_lists')"
                :description="$t('customers.price_lists_description')"
              >
                <template #header-action>
                  <SelectorQuickAdd
                    :entities="allPriceLists"
                    :selection="addedPriceListsIds"
                    entity-key="price_list"
                    :show-image="false"
                    class="sm:w-60! lg:w-96!"
                    @add="addPriceList($event)"
                    @remove="removePriceList($event)"
                  />
                </template>
                <div>
                  <TableView
                    :mode="TableMode.Simple"
                    entity-key="price_list"
                    :columns="priceListColumns"
                    :data="addedPriceLists"
                    :init-visibility-state="visibilityState"
                    :pinned-state="
                      viewport.isGreaterThan('xs') ? null : undefined
                    "
                  />
                </div>
              </ContentEditCard>
              <DefineAddCompanyPriceList v-slot="{ variant }">
                <TooltipProvider :delay-duration="100">
                  <Tooltip :disabled="companyPriceListSlots.length > 0">
                    <TooltipTrigger as-child>
                      <span :tabindex="companyPriceListSlots.length ? -1 : 0">
                        <ButtonIcon
                          icon="new"
                          :variant="variant"
                          :disabled="!companyPriceListSlots.length"
                          @click="addCompanyPriceListOpen = true"
                        >
                          {{
                            $t('add_entity', {
                              entityKey: 'company_price_list',
                            })
                          }}
                        </ButtonIcon>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {{ $t('customers.company_price_list_no_free_slots') }}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </DefineAddCompanyPriceList>
              <ContentEditCard
                :create-mode="createMode"
                :title="$t('company_set_price', 2)"
                :description="$t('customers.company_set_prices_description')"
              >
                <template v-if="!erpControlledCompany" #header-action>
                  <ReuseAddCompanyPriceList variant="secondary" />
                </template>
                <div class="space-y-4">
                  <Feedback v-if="erpControlledCompany" type="info">
                    <template #title>
                      {{ $t('customers.company_set_prices_external_title') }}
                    </template>
                    <template #description>
                      {{
                        $t('customers.company_set_prices_erp_sync_description')
                      }}
                    </template>
                  </Feedback>
                  <Feedback v-if="showRestrictedBuyersNote" type="info">
                    <template #title>
                      {{
                        $t(
                          'customers.company_set_prices_restricted_buyers_title',
                          { count: restrictedBuyerCount },
                          restrictedBuyerCount,
                        )
                      }}
                    </template>
                    <template #description>
                      {{
                        $t(
                          'customers.company_set_prices_restricted_buyers_description',
                        )
                      }}
                    </template>
                  </Feedback>
                  <TableView
                    :mode="TableMode.Simple"
                    entity-key="company_price_list"
                    id-column="key"
                    :columns="companyPriceListColumns"
                    :data="companyPriceListRows"
                    :pinned-state="
                      viewport.isGreaterThan('xs') ? null : undefined
                    "
                  >
                    <template v-if="!erpControlledCompany" #empty-actions>
                      <ReuseAddCompanyPriceList />
                    </template>
                  </TableView>
                </div>
              </ContentEditCard>
            </div>
            <ContentEditSubPage
              v-for="entry in openedCompanyPriceLists"
              :key="entry.key"
              :open="activeCompanyPriceListKey === entry.key"
              :back-label="$t('customers.back_to_pricing')"
              @back="closeCompanyPriceList"
            >
              <CompanyPriceListEditor
                :ref="setCompanyPriceEditor(entry.key)"
                v-model:content="entry.content"
                v-model:dirty="entry.contentDirty"
                :list-key="entry.key"
                :price-list="entry.saved"
                :seed="companyPriceListSeed(entry)"
                :active="entry.active"
              />
            </ContentEditSubPage>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 3"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              :create-mode="createMode"
              :title="$t('order', 2)"
              :description="$t('customers.orders_description')"
            >
              <div>
                <TableView
                  :mode="TableMode.Simple"
                  entity-key="order"
                  :columns="orderColumns"
                  :data="ordersList"
                  :page-size="20"
                  :pinned-state="null"
                  :empty-icon="LucidePackage"
                  :loading="ordersLoading"
                  :error="ordersError"
                  :on-retry="loadOrders"
                />
              </div>
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 4"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard :create-mode="false" :title="$t('settings')">
              <div class="space-y-4">
                <ContentCardHeader
                  :title="$t('customers.product_access')"
                  :description="$t('customers.product_access_description')"
                  size="md"
                />
                <ContentSwitch
                  v-model:checked="entityDataUpdate.limitedProductAccess"
                  :label="$t('customers.product_access_restrict_label')"
                  :description="
                    $t('customers.product_access_restrict_description')
                  "
                />
                <ContentCardHeader
                  :title="$t('customers.vat_settings')"
                  :description="$t('customers.vat_settings_description')"
                  size="md"
                />
                <ContentSwitch
                  :checked="!entityDataUpdate.exVat"
                  :label="$t('customers.charge_vat')"
                  :description="$t('customers.charge_vat_description')"
                  @update:checked="entityDataUpdate.exVat = !$event"
                />
                <Feedback v-if="showViesWarning" type="warning">
                  <template #description>
                    {{ $t('customers.vat_not_charged_vies_invalid') }}
                  </template>
                </Feedback>
              </div>
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>
        <template #sidebar>
          <ContentEditSummary
            v-model:active="entityDataUpdate.active"
            v-bind="summaryProps"
          >
            <template #after-summary>
              <ul
                v-if="vatNumberValidated"
                v-auto-animate
                class="-mt-1 space-y-3 text-sm"
              >
                <li
                  class="text-muted-foreground flex items-center justify-between gap-2 text-right"
                >
                  <span class="text-foreground text-left font-bold">
                    {{ $t('customers.vat_number') }}:
                  </span>
                  <ContentTextTooltip
                    :trigger-class="
                      cn(
                        vatValid ? 'decoration-positive' : 'decoration-warning',
                        'decoration-2',
                      )
                    "
                  >
                    {{ entityData.vatNumber }}
                    <template #tooltip>
                      <p :class="cn('p-2', vatValid ? 'pb-0' : '')">
                        <i18n-t
                          class="block max-w-75"
                          :keypath="
                            vatValid
                              ? 'customers.vat_veis_valid'
                              : 'customers.vat_veis_invalid'
                          "
                          tag="span"
                          scope="global"
                        >
                          <template #veis>
                            <a
                              class="underline underline-offset-2"
                              href="https://ec.europa.eu/taxation_customs/vies/#/vat-validation"
                              target="_blank"
                            >
                              {{ $t('customers.veis') }}
                            </a>
                          </template>
                        </i18n-t>
                      </p>
                      <ContentDataList
                        v-if="vatValid"
                        class="block max-w-75 pb-2"
                        :label="$t('customers.vat_validation_summary_label')"
                        :data-list="vatValidationSummary"
                      />
                    </template>
                  </ContentTextTooltip>
                </li>
              </ul>
              <ContentDataList
                v-if="!createMode"
                :label="$t('sales')"
                :data-list="salesSummary"
              />
              <ContentDataList
                v-if="vatNumberValidated && !createMode && otherSummary.length"
                :data-list="otherSummary"
              />
              <ContentDataList
                v-if="
                  vatNumberValidated && !createMode && pricingSummary.length
                "
                :label="$t('navigation.pricing')"
                :data-list="pricingSummary"
              />
            </template>
          </ContentEditSummary>
        </template>
      </ContentEditMain>
    </form>
  </ContentEditWrap>
</template>
