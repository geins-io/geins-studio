<script setup lang="ts">
// =====================================================================================
// IMPORTS & TYPES
// =====================================================================================
import { getLocalTimeZone, today } from '@internationalized/date';
import { toTypedSchema } from '@vee-validate/zod';
import { useDebounceFn } from '@vueuse/core';
import * as z from 'zod';
import {
  DataItemDisplayType,
  SelectorMode,
  SelectorEntityType,
  TableMode,
} from '#shared/types';
import type {
  QuotationBase,
  Quotation,
  QuotationCreate,
  QuotationUpdate,
  QuotationApiOptions,
  QuotationItem,
  QuotationItemCreate,
  QuotationProductRow,
  QuotationTotal,
  QuotationDiscountRequest,
  QuotationMessage,
  QuotationMessageType,
  QuotationOrderDetails,
  QuotationRevision,
  QuotationStatus,
  StatusTransitionRequest,
  ExtendTransitionRequest,
  SelectorEntity,
  SelectorSelectionQuery,
  Address,
  ProductApiOptions,
  ChangelogEntry,
  EntityBaseWithName,
  QuotationOwner,
  GeinsApiError,
  SalesCoverageRep,
} from '#shared/types';
import {
  ENTITIES,
  entityEditUrl,
  NEW_ENTITY_URL_SEGMENT,
} from '#shared/utils/entities';
import {
  canChangeOurReference,
  canEditOrderDetails,
  canReviseQuotation,
  isAnsweredRequest,
  isQuotationDeletable,
  isQuotationEditable,
  isQuotationExternal,
  isReplacedVersion,
  isRevisionBuyerLocked,
  isRevisionDraft,
  openRevisionDraft,
  ORDER_DETAILS_FIELDS,
  orderDetailsFormValues,
  orderDetailsRequest,
  QUOTATION_OUR_REFERENCE_MAX_LENGTH,
  QUOTATION_OWNER_NAME_MAX_LENGTH,
  quotationSalesEntry,
  replacingVersion,
  revisionSendBlock,
  revisionsByNumber,
  revisionSuffix,
} from '#shared/utils/quotation';
import type { RevisionSendBlock } from '#shared/utils/quotation';
import { formatSalesSource, toItems } from '#shared/utils/sales-district';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/components/ui/toast/use-toast';
import type {
  QuotationOwnerOption,
  QuotationOwnerRequest,
} from '@/utils/quotation-owner';
import type { ColumnDef, Row } from '@tanstack/vue-table';

// =====================================================================================
// COMPOSABLES & STORES
// =====================================================================================
const scope = 'pages/orders/quotations/[id].vue';
const { t } = useI18n();
const { toast } = useToast();
const { showGlobalErrorToast } = useApiErrorToast();
const { formatDate } = useDate();
const { geinsLogError } = useGeinsLog(scope);
const router = useRouter();
const accountStore = useAccountStore();
const breadcrumbsStore = useBreadcrumbsStore();
const userStore = useUserStore();

// =====================================================================================
// API & REPOSITORY SETUP
// =====================================================================================
const { orderApi, customerApi, productApi, changelogApi } =
  useGeinsRepository();
const { channels } = storeToRefs(accountStore);
const currentChannels = computed(() => channels.value);
const { getFallbackSelection, transformProductsToSelectorEntities } =
  useSelector();

// =====================================================================================
// FORM VALIDATION SCHEMA
// =====================================================================================
// Only the create step requires an owner. A draft blocks Send without one
// instead, so a draft saved ownerless (e.g. through the API) opens with no field error.
// One that has an owner can't empty the field: the API can't remove an owner.
// (useEntityEdit's createMode, same rule, doesn't exist yet at this point.)
const requireOwner = useRoute().params.id === NEW_ENTITY_URL_SEGMENT;
const formSchema = toTypedSchema(
  z.object({
    details: z.object({
      name: z.string().min(1, t('entity_required', { entityKey: 'name' })),
      accountId: z
        .string()
        .min(1, t('entity_required', { entityKey: 'company' })),
      // A sales rep's name or a free-text name
      owner: z
        .string()
        .trim()
        .max(
          QUOTATION_OWNER_NAME_MAX_LENGTH,
          t('form.max_characters', { max: QUOTATION_OWNER_NAME_MAX_LENGTH }),
        )
        .refine(
          (value) => !!value || !requireOwner,
          t('entity_required', { entityKey: 'owner' }),
        )
        // Sent mode unmounts the field, which empties it
        .refine(
          (value) => !!value || sentMode.value || !savedOwner.value?.name,
          t('orders.order_details_cannot_clear'),
        ),
      ourReference: z
        .string()
        .trim()
        .max(
          QUOTATION_OUR_REFERENCE_MAX_LENGTH,
          t('form.max_characters', { max: QUOTATION_OUR_REFERENCE_MAX_LENGTH }),
        )
        .optional(),
      buyerId: z.string().optional(),
      channelId: z
        .string()
        .min(1, t('entity_required', { entityKey: 'channel' })),
      marketId: z
        .string()
        .min(1, t('entity_required', { entityKey: 'market' })),
      expirationDate: z.string().optional(),
      paymentTerms: z.string().optional(),
      requireConfirmation: z.boolean().optional(),
    }),
    // Only a draft mounts these fields; elsewhere they stay empty and pass
    orderDetails: createOrderDetailsSchema(t, () =>
      orderDetailsEditable.value ? storedOrderDetails.value : undefined,
    ),
  }),
);

// =====================================================================================
// ENTITY DATA SETUP
// =====================================================================================
const entityBase: QuotationCreate = {
  channelId: '',
  marketId: '',
  name: '',
};

// =====================================================================================
// UI STATE MANAGEMENT
// =====================================================================================
// Sent mode = the read-only layout — set from API response in parseEntityData
const sentMode = ref(false);
// Owned by an external system (e.g. Monitor): read-only in any status
const externallyManaged = ref(false);
const externalSystem = ref('');
const canDelete = ref(false);
const communications = ref<QuotationMessage[]>([]);
// What the API holds; edits are sent as changes against it
const storedOrderDetails = ref<QuotationOrderDetails | null>(null);
const orderDetailsEditable = ref(false);
const savedOwner = ref<QuotationOwner | null>(null);
// A picked suggestion beats matching its name: reps can share a name, and a
// free-text owner can be named like a rep
const pickedOwner = ref<EntityBaseWithName | null>(null);
const savedOurReference = ref<QuotationOwner | null>(null);

// Discount & shipping (standalone refs, not form fields)
const discountType = ref<'percent' | 'fixedAmount'>('percent');
const discountValue = ref<string>('');
const shippingFeeInput = ref<string>('');

// Live preview state
const previewTotal = ref<QuotationTotal | null>(null);
const previewLoading = ref(false);

// Guard flag: prevents watchers from mutating entityDataUpdate during initial load
const isInitialLoadComplete = ref(false);

// Tabs & Steps
// A replaced version has no Communication tab: the chain's one thread is
// read and written on the live version
const showCommunication = computed(
  () => sentMode.value && !replacedVersion.value,
);
const changelogTab = computed(() => (showCommunication.value ? 2 : 1));
const tabs = computed(() =>
  createMode.value
    ? [t('general'), t('product', 2)]
    : sentMode.value
      ? [
          t('general'),
          ...(showCommunication.value ? [t('communication')] : []),
          t('changelog.tab_title'),
        ]
      : [t('general'), t('product', 2)],
);

// Changelog state
const changelogEntries = ref<ChangelogEntry[]>([]);
const changelogLoading = ref(false);
const changelogError = ref(false);

const stepValidationMap: Record<number, string> = {
  1: 'details',
};

// Company & User selection
const companies = ref<CustomerCompany[]>([]);
const buyers = ref<CompanyBuyer[]>([]);
const selectedCompanyId = ref<string>('');
const selectedAccountName = ref<string>('');
const selectedCompany = ref<CustomerCompany | undefined>();

// Edit mode state
const quotationTotal = ref<QuotationTotal | null>(null);

// Computed: prefer live preview total, fall back to saved total
const displayTotal = computed<QuotationTotal | null>(
  () => previewTotal.value ?? quotationTotal.value,
);

// Computed: build discount request from standalone refs
const discountRequest = computed<QuotationDiscountRequest | null>(() => {
  const val = Number(discountValue.value);
  if (!val || isNaN(val)) return null;
  return { type: discountType.value, value: val };
});

const selectedBillingAddressId = ref<string>('');
const selectedShippingAddressId = ref<string>('');
const billingAddress = ref<Address | null>(null);
const shippingAddress = ref<Address | null>(null);
const paymentTermsOptions = [
  'Net 15',
  'Net 30',
  'Net 45',
  'Net 60',
  'Due on receipt',
];

// SKU selector state (Products tab)
const productsWithSkus = ref<SelectorEntity[]>([]);
const loadingProducts = ref(false);

// Items source of truth — populated from GET, update, or preview response
const displayItems = ref<QuotationItem[]>([]);

// Derived SKU selection for SelectorPanel (read-only)
const skuSelection = computed<SelectorSelectionInternal>(() => ({
  ...getFallbackSelection(),
  ids: displayItems.value.map((item) => item.skuId),
}));

const getItemName = (item: QuotationItem) => {
  const hasSkuName = item.skuName && item.skuName !== '-';
  const skuNamePart = hasSkuName ? ` (${item.skuName})` : '';
  return `${item.name}${skuNamePart}`;
};

// Derived table rows from displayItems
const quotationProductRows = computed<QuotationProductRow[]>(() => {
  const currency =
    selectedCurrency.value || entityData.value?.currency || 'SEK';
  return displayItems.value.map((item) => {
    return {
      _id: item.skuId,
      product: getItemName(item),
      skuId: item.skuId,
      quantity: item.quantity,
      image: item.primaryImage || '',
      price: {
        price: item.ordPrice ? String(item.ordPrice) : '',
        currency,
      },
      priceListPrice: {
        price:
          item.listPrice && item.listPrice !== item.ordPrice
            ? String(item.listPrice)
            : '---',
        currency,
      },
      quotationPrice: {
        price:
          item.unitPrice !== undefined
            ? String(item.unitPrice)
            : item.listPrice
              ? String(item.listPrice)
              : '',
        currency,
      },
      rowTotal: {
        price: String(item.rowTotal),
        currency,
      },
      articleNumber: item.articleNumber || '',
    };
  });
});

// Build quotation items payload from displayItems
const quotationItems = computed<QuotationItemCreate[]>(() =>
  displayItems.value.map((item) => ({
    skuId: item.skuId,
    quantity: item.quantity,
    ...(item.unitPrice !== undefined && item.unitPrice !== item.listPrice
      ? { unitPrice: item.unitPrice }
      : {}),
  })),
);

const handleQuantityChange = (
  value: string | number,
  row: Row<QuotationProductRow>,
) => {
  const skuId = row.original._id;
  const item = displayItems.value.find((i) => i.skuId === skuId);
  if (!item) return;
  item.quantity = Math.max(1, Number(value) || 1);
  displayItems.value = [...displayItems.value];
  debouncedCallPreview();
};

const handleQuotationPriceChange = (
  value: string | number,
  row: Row<QuotationProductRow>,
) => {
  const skuId = row.original._id;
  const item = displayItems.value.find((i) => i.skuId === skuId);
  if (!item) return;
  const normalized = String(value).replace(',', '.');
  const num = Number(normalized);
  // Reset to undefined if value is empty, invalid, or matches the list price
  item.unitPrice =
    normalized === '' || isNaN(num) || num === item.listPrice ? undefined : num;
  displayItems.value = [...displayItems.value];
  debouncedCallPreview();
};

const removeSkuFromSelection = (rowData: QuotationProductRow) => {
  displayItems.value = displayItems.value.filter(
    (item) => item.skuId !== rowData._id,
  );
  debouncedCallPreview();
};

// =====================================================================================
// LIVE PREVIEW
// =====================================================================================
const callPreview = async () => {
  if (createMode.value || sentMode.value || !entityId.value) return;
  const items = quotationItems.value;
  if (items.length === 0) {
    previewTotal.value = null;
    return;
  }
  previewLoading.value = true;
  try {
    const response = await orderApi.quotation.preview(entityId.value, {
      suggestedShippingFee:
        shippingFeeInput.value !== ''
          ? Number(shippingFeeInput.value)
          : undefined,
      discount: discountRequest.value || undefined,
      items,
    });
    previewTotal.value = response.total;
    if (response.items?.length) {
      displayItems.value = response.items;
    }
  } catch (error) {
    geinsLogError('Failed to fetch preview:', error);
  } finally {
    previewLoading.value = false;
  }
};
const debouncedCallPreview = useDebounceFn(callPreview, 500);

// Build a placeholder QuotationItem for a newly added SKU, using productsWithSkus
// data for display info. Prices are zeroed out; the API will fill them in on success.
const createPlaceholderItem = (skuId: string): QuotationItem => {
  let productName = skuId;
  let skuName = '';
  let articleNumber = '';
  let primaryImage = '';
  for (const product of productsWithSkus.value) {
    const sku = product.skus?.find((s) => s._id === skuId);
    if (sku) {
      productName = product.name;
      skuName = sku.name || '';
      articleNumber = product.articleNumber || '';
      primaryImage = product.thumbnail || product.image || '';
      break;
    }
  }
  return {
    _id: skuId,
    _type: 'quotation_item',
    skuId,
    quantity: 1,
    name: productName,
    skuName,
    articleNumber,
    primaryImage,
    ordPrice: 0,
    ordPriceIncVat: 0,
    listPrice: 0,
    listPriceIncVat: 0,
    rowTotal: 0,
    rowTotalIncVat: 0,
  };
};

// Handle SelectorPanel save — optimistically add new SKUs before calling preview
const updateSkuSelection = async (
  updatedSelection: SelectorSelectionInternal,
) => {
  const newIds = updatedSelection.ids || [];
  const currentSkuIds = new Set(displayItems.value.map((item) => item.skuId));
  const newIdSet = new Set(newIds);

  // Remove deselected SKUs
  displayItems.value = displayItems.value.filter((item) =>
    newIdSet.has(item.skuId),
  );

  // Add placeholder items for newly added SKUs so they are visible even if the
  // preview API call fails. The placeholders will be replaced by the API response
  // on success.
  const addedSkuIds = newIds.filter((id) => !currentSkuIds.has(id));
  if (addedSkuIds.length > 0) {
    displayItems.value = [
      ...displayItems.value,
      ...addedSkuIds.map(createPlaceholderItem),
    ];
  }

  await callPreview();
};

// Columns for quotation products table
const { getColumns, addActionsColumn, orderAndFilterColumns } =
  useColumns<QuotationProductRow>();

const selectedSkuColumns = computed<ColumnDef<QuotationProductRow>[]>(() => {
  if (quotationProductRows.value.length === 0) return [];

  const columns = getColumns(quotationProductRows.value, {
    sortable: false,
    includeColumns: [
      'product',
      'skuId',
      'quantity',
      'price',
      'priceListPrice',
      'quotationPrice',
      'rowTotal',
    ],
    columnTitles: {
      product: t('product'),
      skuId: t('orders.sku_id'),
      quantity: t('quantity'),
      price: t('orders.base_price'),
      priceListPrice: t('orders.price_list_price'),
      quotationPrice: t('orders.quotation_price'),
      rowTotal: t('orders.row_total'),
    },
    columnTypes: {
      product: 'product',
      skuId: 'default',
      quantity: 'editable-number',
      price: 'currency',
      priceListPrice: 'currency',
      quotationPrice: 'editable-currency',
      rowTotal: 'currency',
    },
    columnCellProps: {
      quantity: {
        onBlur: handleQuantityChange,
        placeholder: '1',
      },
      quotationPrice: {
        onBlur: handleQuotationPriceChange,
        placeholder: '0',
      },
    },
  });

  addActionsColumn(
    columns,
    {
      onDelete: (rowData: QuotationProductRow) =>
        removeSkuFromSelection(rowData),
    },
    'delete',
  );

  return orderAndFilterColumns(columns, [
    'product',
    'skuId',
    'quantity',
    'price',
    'priceListPrice',
    'quotationPrice',
    'rowTotal',
    'actions',
  ]);
});

// The sales reps who reach the selected company, as owner suggestions
const salesRepOptions = ref<QuotationOwnerOption[]>([]);
let salesRepOptionsRequest = 0;
const loadSalesRepOptions = async (companyId?: string) => {
  const request = ++salesRepOptionsRequest;
  salesRepOptions.value = [];
  if (!companyId) return;
  try {
    const coverage = await customerApi.company.salesCoverage(companyId);
    const coveredReps = toItems<SalesCoverageRep>(coverage?.salesReps);
    const salesOrganizationIds = [
      ...new Set(coveredReps.map((rep) => rep.salesOrganizationId)),
    ];
    const reps = salesOrganizationIds.length
      ? await customerApi.salesRep.queryAll({
          active: true,
          salesOrganizationIds,
        })
      : [];
    if (request !== salesRepOptionsRequest) return;
    salesRepOptions.value = quotationRepOwnerOptions(coveredReps, reps);
  } catch (error) {
    // Free text and the saved owner still work without suggestions
    geinsLogError('Failed to load sales reps:', error);
  }
};

const availableBuyers = computed(() => {
  return selectedCompany.value?.buyers?.filter((b) => b.active) || [];
});

const ownerOptions = computed<QuotationOwnerOption[]>(() =>
  quotationOwnerOptions(salesRepOptions.value, savedOwner.value),
);

const ownerRequest = (text: string | null | undefined): QuotationOwnerRequest =>
  quotationOwnerRequest(
    text,
    ownerOptions.value,
    savedOwner.value,
    pickedOwner.value,
  );

// Picking the rep a free-text owner is named after leaves the text, and so the
// form, unchanged: carry the switch to the update data here
const selectOwner = (rep: EntityBaseWithName) => {
  pickedOwner.value = rep;
  if (createMode.value || !isInitialLoadComplete.value) return;
  entityDataUpdate.value = {
    ...entityDataUpdate.value,
    ...ownerRequest(rep.name),
  };
};

// Resolved display names for current owner and buyer
const currentOwnerName = computed(() => {
  // Sent mode unmounts the owner field, which clears it on the form
  if (sentMode.value) return savedOwner.value?.name || '';
  const text = form.values.details?.owner?.trim() || '';
  return findEntityByName(text, ownerOptions.value)?.name ?? text;
});

const ourReferenceRequest = (text: string | null | undefined) =>
  quotationOurReferenceRequest(text, savedOurReference.value);

const currentOurReference = computed(() =>
  // Sent mode unmounts this field too
  sentMode.value
    ? quotationOurReferenceText(savedOurReference.value)
    : form.values.details?.ourReference?.trim() || '',
);

const currentBuyerName = computed(() => {
  const buyerId = form.values.details?.buyerId;
  if (!buyerId) return '';
  const buyer = availableBuyers.value.find((b) => b._id === buyerId);
  return fullName(buyer);
});

// Channels available to the selected company
const availableChannels = computed(() => {
  if (!selectedCompany.value?.channels) return [];
  return currentChannels.value.filter((ch) =>
    selectedCompany.value!.channels!.includes(ch._id),
  );
});

// Selected channel resolved from form's channelId
const selectedChannel = computed(() => {
  const id = form.values.details?.channelId;
  if (!id) return undefined;
  return currentChannels.value.find((ch) => ch._id === id);
});

// Markets available on the selected channel
const availableMarkets = computed(() => selectedChannel.value?.markets ?? []);

// Selected market resolved from form's marketId (within selected channel)
const selectedMarket = computed(() => {
  const id = form.values.details?.marketId;
  if (!id) return undefined;
  return availableMarkets.value.find((m) => m._id === id);
});

// Currency derived from selected market (used by table rows / preview / display)
const selectedCurrency = computed(
  () => selectedMarket.value?.currency?._id ?? '',
);

// v-model bridge between form's marketId field and FormInputMarketSelect
const marketIdModel = computed<string>({
  get: () => form.values.details?.marketId ?? '',
  set: (value) => form.setFieldValue('details.marketId', value ?? ''),
});

const isMarketDisabled = computed(() => !form.values.details?.channelId);

const displayChannelId = computed(
  () => form.values.details?.channelId || entityData.value?.channelId || '',
);
const displayMarketId = computed(
  () => form.values.details?.marketId || entityData.value?.marketId || '',
);
const displayChannel = computed(() =>
  currentChannels.value.find((ch) => ch._id === displayChannelId.value),
);
const displayMarket = computed(() => {
  const ch = displayChannel.value;
  if (ch?.markets) {
    const m = ch.markets.find((mk) => mk._id === displayMarketId.value);
    if (m) return m;
  }
  // Fallback: search across all channels (covers cases where channel context was lost)
  for (const channel of currentChannels.value) {
    const m = channel.markets?.find((mk) => mk._id === displayMarketId.value);
    if (m) return m;
  }
  return undefined;
});
const displayMarketLabel = computed(() => {
  const m = displayMarket.value;
  if (!m) return '';
  return `${m.country?.name ?? m._id} (${m.currency?._id ?? ''})`;
});

// Default market id for a channel (its configured defaultMarket)
const getDefaultMarketIdForChannel = (channelId: string): string => {
  const channel = currentChannels.value.find((ch) => ch._id === channelId);
  if (!channel?.markets?.length) return '';
  const defaultMarket = channel.markets.find(
    (m) => m._id === String(channel.defaultMarket),
  );
  return defaultMarket?._id ?? channel.markets[0]?._id ?? '';
};

// =====================================================================================
// ENTITY EDIT COMPOSABLE
// =====================================================================================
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
  validateOnChange,
  hasUnsavedChanges,
  unsavedChangesDialogOpen,
  confirmLeave,
  createEntity,
  updateEntity,
  deleteEntity,
  parseAndSaveData,
  setOriginalSavedData,
  cancelPendingFormSync,
} = useEntityEdit<
  QuotationBase,
  Quotation,
  QuotationCreate,
  QuotationUpdate,
  QuotationApiOptions
>({
  entity: ENTITIES.quotation,
  repository: orderApi.quotation,
  validationSchema: formSchema,
  initialEntityData: entityBase,
  initialUpdateData: {} as QuotationUpdate,
  stepValidationMap,
  excludeSaveFields: [
    'billingAddress',
    'shippingAddress',
    'company',
    'owner',
    'ourReference',
    'customer',
    'communication',
    'changelog',
    'total',
    'createdAt',
    'modifiedAt',
    'orderId',
    'quotationNumber',
    'status',
    'currency',
    'channelId',
    'marketId',
  ],
  reshapeEntityData: (entityData) => ({
    ...entityData,
    // Normalize update-relevant fields to match onFormValuesChange shape
    ...savedQuotationOwnerRequest(entityData.owner),
    // Set only once the seller changes it, so a fresh load has none
    ourReferenceName: undefined,
    customerId: entityData.customer?._id || undefined,
    companyId: entityData.company?._id || undefined,
    billingAddressId: entityData.billingAddress?._id || undefined,
    shippingAddressId: entityData.shippingAddress?._id || undefined,
    items: (entityData.items || []).map((item) => ({
      skuId: item.skuId,
      quantity: item.quantity,
      ...(item.unitPrice !== undefined && item.unitPrice !== item.listPrice
        ? { unitPrice: item.unitPrice }
        : {}),
    })),
    discount: entityData.discount?.value ? entityData.discount : undefined,
    settings: entityData.settings ?? { requireConfirmation: false },
    // Only the seller's pending changes go here, so a fresh load has none
    orderDetails: undefined,
    validPaymentMethods:
      entityData.validPaymentMethods?.map((pm) => ({
        paymentId: String(pm.paymentId),
      })) ?? [],
    validShippingMethods:
      entityData.validShippingMethods?.map((sm) => ({
        shippingId: String(sm.shippingId),
        shippingFee: sm.shippingFee,
      })) ?? [],
  }),
  getInitialFormValues: () => ({
    details: {
      name: '',
      accountId: '',
      owner: '',
      ourReference: '',
      buyerId: '',
      channelId: '',
      marketId: '',
      expirationDate: '',
      paymentTerms: 'Net 30',
      requireConfirmation: false,
    },
    orderDetails: orderDetailsFormValues(),
  }),
  parseEntityData: (quotation: Quotation) => {
    breadcrumbsStore.setCurrentTitle(entityPageTitle.value);
    entityLiveStatus.value =
      quotation.status === 'pending' || quotation.status === 'accepted';
    quotationTotal.value = quotation.total || null;
    previewTotal.value = null;

    externallyManaged.value = isQuotationExternal(quotation);
    externalSystem.value = formatSalesSource(
      quotation.externalReference?.system ?? '',
    );
    sentMode.value = !isQuotationEditable(quotation);
    canDelete.value = isQuotationDeletable(quotation);
    communications.value = quotation.communication || [];
    storedOrderDetails.value = quotation.orderDetails ?? null;
    orderDetailsEditable.value = canEditOrderDetails(quotation);

    // Discount & shipping fee from API response
    if (quotation.discount) {
      discountType.value = quotation.discount.type;
      discountValue.value = String(quotation.discount.value);
    } else {
      discountType.value = 'percent';
      discountValue.value = '';
    }
    shippingFeeInput.value = quotation.suggestedShippingFee
      ? String(quotation.suggestedShippingFee)
      : '';

    // Set company info (selectedCompany is already fetched in onMounted for edit mode)
    const companyId = quotation.company?._id || '';
    selectedCompanyId.value = companyId;
    selectedAccountName.value = quotation.company?.name || '';

    savedOwner.value = quotation.owner ?? null;
    pickedOwner.value = null;
    const owner = quotationOwnerText(quotation.owner, ownerOptions.value);
    savedOurReference.value = quotation.ourReference ?? null;
    const buyerId = quotation.customer?._id || '';

    // Set address data from API response
    selectedBillingAddressId.value = quotation.billingAddress?._id || '';
    selectedShippingAddressId.value = quotation.shippingAddress?._id || '';
    billingAddress.value = quotation.billingAddress;
    shippingAddress.value = quotation.shippingAddress;

    // No fallback: a default shown here but never saved would let Send go out
    // with no terms. Left empty, Send stays blocked until the seller sets them.
    const paymentTerms = quotation.terms || '';

    // Set items from API response as the source of truth
    displayItems.value = quotation.items || [];

    form.setValues({
      details: {
        name: quotation.name || '',
        accountId: companyId,
        owner,
        ourReference: quotationOurReferenceText(quotation.ourReference),
        buyerId,
        channelId: quotation.channelId || '',
        marketId: quotation.marketId || '',
        expirationDate: quotation.validTo || '',
        paymentTerms,
        requireConfirmation: quotation.settings?.requireConfirmation ?? false,
      },
      // Left empty where they're locked, so nothing is validated or sent
      orderDetails: orderDetailsFormValues(
        orderDetailsEditable.value ? quotation.orderDetails : undefined,
      ),
    });
  },
  prepareCreateData: (formData) => {
    return {
      channelId: formData.details.channelId,
      marketId: formData.details.marketId,
      name: formData.details.name,
      companyId: formData.details.accountId || undefined,
      ...ownerRequest(formData.details.owner),
      ...ourReferenceRequest(formData.details.ourReference),
      customerId: formData.details.buyerId || undefined,
      terms: formData.details.paymentTerms || undefined,
      items: quotationItems.value.length > 0 ? quotationItems.value : undefined,
      discount: discountRequest.value || undefined,
      suggestedShippingFee:
        shippingFeeInput.value !== ''
          ? Number(shippingFeeInput.value)
          : undefined,
      settings: { requireConfirmation: formData.details.requireConfirmation },
    };
  },
  prepareUpdateData: (formData, _entity) => ({
    name: formData.details.name,
    validTo: formData.details.expirationDate || null,
    ...ownerRequest(formData.details.owner),
    ...ourReferenceRequest(formData.details.ourReference),
    customerId: formData.details.buyerId || undefined,
    companyId: formData.details.accountId || undefined,
    billingAddressId: selectedBillingAddressId.value || undefined,
    shippingAddressId: selectedShippingAddressId.value || undefined,
    terms: formData.details.paymentTerms || undefined,
    items: quotationItems.value,
    discount: discountRequest.value || undefined,
    suggestedShippingFee:
      shippingFeeInput.value !== ''
        ? Number(shippingFeeInput.value)
        : undefined,
    settings: { requireConfirmation: formData.details.requireConfirmation },
    orderDetails: orderDetailsRequest(
      formData.orderDetails,
      storedOrderDetails.value,
    ),
  }),
  onFormValuesChange: (values) => {
    if (createMode.value) {
      entityDataCreate.value = {
        channelId: values.details.channelId,
        marketId: values.details.marketId,
        name: values.details.name,
        companyId: values.details.accountId || undefined,
        ...ownerRequest(values.details.owner),
        ...ourReferenceRequest(values.details.ourReference),
        customerId: values.details.buyerId || undefined,
        items:
          quotationItems.value.length > 0 ? quotationItems.value : undefined,
        settings: { requireConfirmation: values.details.requireConfirmation },
      };
    } else {
      // In sent mode, form fields are unmounted and VeeValidate clears their values.
      // Skip the update to preserve entityDataUpdate from reshapeEntityData.
      // During initial load, the debounced callback fires after setOriginalSavedData,
      // which would overwrite entityDataUpdate and cause false unsaved changes.
      if (sentMode.value || !isInitialLoadComplete.value) return;
      entityDataUpdate.value = {
        ...entityDataUpdate.value,
        name: values.details.name,
        validTo: values.details.expirationDate || null,
        ...ownerRequest(values.details.owner),
        ...ourReferenceRequest(values.details.ourReference),
        customerId: values.details.buyerId || undefined,
        companyId: values.details.accountId || undefined,
        billingAddressId: selectedBillingAddressId.value || undefined,
        shippingAddressId: selectedShippingAddressId.value || undefined,
        terms: values.details.paymentTerms || undefined,
        items: quotationItems.value,
        discount: discountRequest.value || undefined,
        suggestedShippingFee:
          shippingFeeInput.value !== ''
            ? Number(shippingFeeInput.value)
            : undefined,
        settings: {
          requireConfirmation: values.details.requireConfirmation ?? false,
        },
        orderDetails: orderDetailsRequest(
          values.orderDetails,
          storedOrderDetails.value,
        ),
      };
    }
  },
});

// =====================================================================================
// ERROR HANDLING SETUP
// =====================================================================================
const { handleFetchResult, throwPageError } = usePageError({
  entity: ENTITIES.quotation,
  entityId: entityId.value,
  scope,
});

// =====================================================================================
// DELETE FUNCTIONALITY
// =====================================================================================
const { deleteDialogOpen, deleting, openDeleteDialog, confirmDelete } =
  useDeleteDialog(deleteEntity, entityListUrl);

// =====================================================================================
// DATA FETCHING
// =====================================================================================
// Fetch companies
const fetchCompanies = async () => {
  companies.value = await customerApi.company.list({
    fields: ['buyers'],
  });
};

// Fetch products with SKUs for product selector
const fetchProducts = async () => {
  loadingProducts.value = true;
  try {
    const channelId = entityData.value?.channelId;
    const currency = entityData.value?.currency;
    const options: ProductApiOptions = { fields: ['media', 'skus'] };
    const selection: SelectorSelectionQuery = {
      ...(channelId && { channelIds: [channelId] }),
      ...(currency && { currencyIds: [currency] }),
    };
    const hasFilters = channelId || currency;
    const response = hasFilters
      ? await productApi.query(
          { include: [{ selections: [selection] }] },
          options,
        )
      : await productApi.list(options);

    productsWithSkus.value = transformProductsToSelectorEntities(
      response?.items || [],
    );
  } catch (error) {
    geinsLogError('Failed to fetch products:', error);
  } finally {
    loadingProducts.value = false;
  }
};

// Fetch changelog entries — non-blocking, errors captured in changelogError
const fetchChangelog = async () => {
  if (!entityId.value) return;
  changelogLoading.value = true;
  changelogError.value = false;
  try {
    changelogEntries.value = await changelogApi.getForEntity(
      'quotation',
      entityId.value,
    );
  } catch (error) {
    geinsLogError('Failed to fetch changelog:', error);
    changelogError.value = true;
  } finally {
    changelogLoading.value = false;
  }
};

// Watch for company selection changes (create mode only)
watch(
  () => form.values.details?.accountId,
  async (newCompanyId) => {
    if (!createMode.value) return;
    if (newCompanyId) {
      selectedCompanyId.value = newCompanyId;
      const company = companies.value.find((c) => c._id === newCompanyId);
      selectedCompany.value = company;
      selectedAccountName.value = company?.name || '';

      // Clear owner, our reference and buyer when company changes
      form.setFieldValue('details.owner', '', false);
      pickedOwner.value = null;
      form.setFieldValue('details.ourReference', '', false);
      loadSalesRepOptions(newCompanyId);
      form.setFieldValue('details.buyerId', '', false);

      // Auto-pick the only channel when company has exactly one;
      // otherwise clear so the user must choose explicitly.
      // Read channel ids directly off the company to avoid relying on a
      // computed that depends on selectedCompany — and write market in the
      // same sync block so we don't race the channel-change watcher.
      const companyChannelIds = company?.channels ?? [];
      if (companyChannelIds.length === 1) {
        const channelId = companyChannelIds[0]!;
        const defaultMarketId = getDefaultMarketIdForChannel(channelId);
        form.setFieldValue('details.channelId', channelId, false);
        form.setFieldValue('details.marketId', defaultMarketId, false);
      } else {
        form.setFieldValue('details.channelId', '', false);
        form.setFieldValue('details.marketId', '', false);
      }
    } else {
      selectedCompany.value = undefined;
      selectedAccountName.value = '';
      loadSalesRepOptions();
      buyers.value = [];
      productsWithSkus.value = [];
      form.setFieldValue('details.channelId', '', false);
      form.setFieldValue('details.marketId', '', false);
    }
  },
);

// When channel changes (create mode only), default the market to the channel's
// default market and clear any incompatible market selection.
watch(
  () => form.values.details?.channelId,
  (newChannelId) => {
    if (!createMode.value) return;
    if (!newChannelId) {
      form.setFieldValue('details.marketId', '', false);
      return;
    }
    const defaultMarketId = getDefaultMarketIdForChannel(newChannelId);
    form.setFieldValue('details.marketId', defaultMarketId, false);
  },
);

// When channels finish loading (accountStore.init races with company selection),
// re-apply the default market if channelId is already set but marketId is empty.
watch(currentChannels, (loaded) => {
  if (!createMode.value || !loaded.length) return;
  const channelId = form.values.details?.channelId;
  if (!channelId || form.values.details?.marketId) return;
  const defaultMarketId = getDefaultMarketIdForChannel(channelId);
  if (defaultMarketId) {
    form.setFieldValue('details.marketId', defaultMarketId, false);
  }
});

// Sync item changes with entityDataUpdate for unsaved changes detection
watch(
  quotationItems,
  () => {
    if (
      createMode.value ||
      !entityDataUpdate.value ||
      !isInitialLoadComplete.value
    )
      return;
    entityDataUpdate.value = {
      ...entityDataUpdate.value,
      items: quotationItems.value,
    };
  },
  { deep: true },
);

// Sync address changes with entityDataUpdate for unsaved changes detection
watch([selectedBillingAddressId, selectedShippingAddressId], () => {
  if (
    createMode.value ||
    !entityDataUpdate.value ||
    !isInitialLoadComplete.value
  )
    return;
  entityDataUpdate.value = {
    ...entityDataUpdate.value,
    billingAddressId: selectedBillingAddressId.value || undefined,
    shippingAddressId: selectedShippingAddressId.value || undefined,
  };
});

// Sync discount & shipping fee with entityDataUpdate for unsaved changes detection
watch([discountType, discountValue, shippingFeeInput], () => {
  if (
    createMode.value ||
    !entityDataUpdate.value ||
    !isInitialLoadComplete.value
  )
    return;
  entityDataUpdate.value = {
    ...entityDataUpdate.value,
    discount: discountRequest.value || undefined,
    suggestedShippingFee:
      shippingFeeInput.value !== ''
        ? Number(shippingFeeInput.value)
        : undefined,
  };
});

// =====================================================================================
// CUSTOMER PANEL HANDLER
// =====================================================================================

const handleCustomerPanelSave = (data: {
  buyerId: string;
  billingAddressId: string;
  shippingAddressId: string;
}) => {
  form.setFieldValue('details.buyerId', data.buyerId);

  // Store address IDs for update payload
  selectedBillingAddressId.value = data.billingAddressId;
  selectedShippingAddressId.value = data.shippingAddressId;

  // Update address display refs so the Customer card reflects changes immediately
  const addresses = selectedCompany.value?.addresses;
  if (addresses) {
    const billing = addresses.find((a) => a._id === data.billingAddressId);
    const shipping = addresses.find((a) => a._id === data.shippingAddressId);
    if (billing) billingAddress.value = billing;
    if (shipping) shippingAddress.value = shipping;
  }
};

// =====================================================================================
// DRAFT SNAPSHOT SYNC
// =====================================================================================
// In draft mode, compare snapshot data (addresses, buyer, company) against
// live company data. If content has changed since the snapshot was taken, update
// local refs so the UI shows current data. Returns true if any snapshot was stale,
// so the caller can auto-save to persist the updated snapshots.

function hasFieldsChanged<T>(
  snapshot: T | null | undefined,
  live: T | null | undefined,
  fields: (keyof T)[],
): boolean {
  if (!snapshot || !live) return false;
  return fields.some((field) => snapshot[field] !== live[field]);
}

const addressFields: (keyof Address)[] = [
  'firstName',
  'lastName',
  'company',
  'careOf',
  'addressLine1',
  'addressLine2',
  'addressLine3',
  'zip',
  'city',
  'region',
  'country',
  'email',
  'phone',
];

const personFields = ['firstName', 'lastName', 'phone'] as const;

function syncCompanySnapshots(): boolean {
  if (sentMode.value) return false;
  const company = selectedCompany.value;
  if (!company) return false;

  let changed = false;

  // --- Addresses ---
  const addresses = company.addresses;
  if (addresses) {
    const liveBilling = addresses.find(
      (a) => a._id === selectedBillingAddressId.value,
    );
    if (
      hasFieldsChanged(billingAddress.value, liveBilling, addressFields) &&
      liveBilling
    ) {
      billingAddress.value = liveBilling;
      changed = true;
    }

    const liveShipping = addresses.find(
      (a) => a._id === selectedShippingAddressId.value,
    );
    if (
      hasFieldsChanged(shippingAddress.value, liveShipping, addressFields) &&
      liveShipping
    ) {
      shippingAddress.value = liveShipping;
      changed = true;
    }
  }

  // --- Buyer (customer) ---
  const buyerSnapshot = entityData.value?.customer;
  const liveBuyer = company.buyers?.find((b) => b._id === buyerSnapshot?._id);
  if (hasFieldsChanged(buyerSnapshot, liveBuyer, [...personFields])) {
    changed = true;
  }

  // --- Company name / VAT ---
  const companySnapshot = entityData.value?.company;
  if (
    companySnapshot &&
    (companySnapshot.name !== company.name ||
      companySnapshot.vatNumber !== company.vatNumber)
  ) {
    selectedAccountName.value = company.name || '';
    changed = true;
  }

  return changed;
}

function hasItemPriceDrift(
  savedItems: QuotationItem[],
  previewItems: QuotationItem[],
): boolean {
  if (sentMode.value || savedItems.length === 0 || previewItems.length === 0)
    return false;

  const savedBySkuId = new Map(savedItems.map((s) => [s.skuId, s]));
  for (const previewItem of previewItems) {
    const saved = savedBySkuId.get(previewItem.skuId);
    if (!saved) continue;
    if (
      saved.ordPrice !== previewItem.ordPrice ||
      saved.listPrice !== previewItem.listPrice
    ) {
      return true;
    }
  }
  return false;
}

// =====================================================================================
// DATA LOADING FOR EDIT MODE
// =====================================================================================
const fetchingData = ref(false);

if (!createMode.value) {
  fetchingData.value = true;

  const { data, error, refresh } = await useAsyncData<Quotation>(
    entityFetchKey.value,
    () => orderApi.quotation.get(entityId.value, { fields: ['all'] }),
  );

  refreshEntityData.value = refresh;

  onMounted(async () => {
    // Validate entity data
    const quotation = handleFetchResult<Quotation>(error.value, data.value);
    // A request the buyer hasn't sent is never shown, even from an old link
    if (quotation.status === 'requestDraft') throwPageError(404);

    // Fetch only the selected company (instead of all companies). Owner
    // suggestions load before parsing: the saved owner's text resolves
    // against them, and without them a rep owner would read as free text.
    const companyId = quotation.company?._id || '';
    if (companyId) {
      const [company] = await Promise.all([
        customerApi.company.get(companyId, {
          fields: ['buyers', 'addresses', 'pricelists'],
        }),
        isQuotationEditable(quotation)
          ? loadSalesRepOptions(companyId)
          : undefined,
      ]);
      selectedCompany.value = company;
    }

    await parseAndSaveData(quotation, false);

    // Fetch products for SKU selector (must await so skuSelection is
    // populated before we take the unsaved-changes baseline snapshot)
    await fetchProducts();

    // Capture saved item prices before preview overwrites them with current pricelist values
    const savedItems: QuotationItem[] = [...(quotation.items || [])];

    // Trigger initial preview so prices are enriched before the snapshot
    if (quotationItems.value.length > 0) {
      await callPreview();
    }

    // Cancel any pending debounced onFormValuesChange that was queued by
    // form.setValues() in parseEntityData — it would mutate entityDataUpdate
    // after the snapshot and cause false unsaved changes.
    cancelPendingFormSync();

    // Set the saved data snapshot after all async data has settled,
    // so the unsaved changes baseline matches the fully populated form
    await nextTick();
    setOriginalSavedData();

    // Sync stale snapshots (addresses, buyer, company) and stale pricelist
    // prices. If either is outdated, auto-save once so the backend re-snapshots
    // the current content and persists current prices.
    const snapshotsDrifted = syncCompanySnapshots();
    const pricesDrifted = hasItemPriceDrift(savedItems, displayItems.value);
    if (snapshotsDrifted || pricesDrifted) {
      await updateEntity(undefined, { fields: ['all'] }, false, true);
      cancelPendingFormSync();
      await nextTick();
      setOriginalSavedData();
    }

    // Enable watchers only after all async loading and snapshot syncing is complete.
    // Prevents debounced onFormValuesChange and reactive watchers from mutating
    // entityDataUpdate after the baseline snapshot, which caused false unsaved changes.
    isInitialLoadComplete.value = true;
    fetchingData.value = false;

    // Fetch changelog non-blocking — errors captured in changelogError
    fetchChangelog();
  });

  // Re-parse entity data when refreshed (e.g., after a status transition).
  // refresh() from useAsyncData updates data.value reactively, but parseAndSaveData
  // is only called explicitly in onMounted — so we watch data for subsequent changes.
  watch(data, async (newData) => {
    if (!newData) return;
    await parseAndSaveData(newData, false);
    cancelPendingFormSync();
    await nextTick();
    setOriginalSavedData();
    fetchChangelog();
  });
} else {
  // Create mode: fetch all companies
  onMounted(async () => {
    await fetchCompanies();
  });
}

// =====================================================================================
// SAVE HANDLER
// =====================================================================================
// Only the order details: a draft may be saved incomplete, and
// sendBlockReasons checks the rest before it can be sent.
const orderDetailsValid = async () => {
  const results = await Promise.all(
    ORDER_DETAILS_FIELDS.map((field) =>
      form.validateField(`orderDetails.${field}`),
    ),
  );
  return results.every((result) => result.valid);
};

// Custom save handler that delays the unsaved-changes snapshot until all
// reactive side effects (quotationItems watcher, debounced onFormValuesChange)
// have settled — matching the pattern used during initial data loading.
const handleSave = async () => {
  const [owner, ourReference, orderDetailsOk] = await Promise.all([
    form.validateField('details.owner'),
    form.validateField('details.ourReference'),
    orderDetailsValid(),
  ]);
  if (!owner.valid || !ourReference.valid || !orderDetailsOk) return;
  // The PATCH answers with the default fields unless asked; `revisions` (the
  // send block, Discard draft) isn't one of them
  const result = await updateEntity(undefined, { fields: ['all'] }, false);
  if (result) {
    cancelPendingFormSync();
    await nextTick();
    setOriginalSavedData();
    fetchChangelog();
  }
};

// =====================================================================================
// SEND READINESS
// =====================================================================================
const revisionBlockMessage = ({ reason, source }: RevisionSendBlock) => {
  switch (reason) {
    case 'requestCanceled':
      return t('orders.send_blocked_request_canceled');
    case 'requestWithdrawn':
      return t('orders.send_blocked_request_withdrawn');
    case 'versionCanceled':
      return t('orders.send_blocked_version_canceled', {
        version: source.revision,
      });
    case 'versionAnswered':
      // Sentence-cased like StatusBadge's default text
      return t('orders.send_blocked_version_answered', {
        version: source.revision,
        status: source.status.charAt(0).toUpperCase() + source.status.slice(1),
      });
  }
};

const sendBlockReasons = computed<string[]>(() => {
  const reasons: string[] = [];
  const revisionBlock = entityData.value && revisionSendBlock(entityData.value);
  if (revisionBlock) {
    reasons.push(revisionBlockMessage(revisionBlock));
  }
  const details = form.values.details;
  if (!details?.name) {
    reasons.push(t('orders.send_requires_name'));
  }
  if (!details?.accountId) {
    reasons.push(t('orders.send_requires_customer'));
  }
  if (!details?.owner?.trim()) {
    reasons.push(t('orders.send_requires_owner'));
  }
  if (!details?.buyerId) {
    reasons.push(t('orders.send_requires_buyer'));
  }
  if (!selectedBillingAddressId.value) {
    reasons.push(t('orders.send_requires_billing_address'));
  }
  if (!selectedShippingAddressId.value) {
    reasons.push(t('orders.send_requires_shipping_address'));
  }
  if (!details?.paymentTerms) {
    reasons.push(t('orders.send_requires_terms'));
  }
  if (quotationItems.value.length === 0) {
    reasons.push(t('orders.send_requires_products'));
  }
  if (hasUnsavedChanges.value) {
    reasons.push(t('orders.send_requires_no_unsaved_changes'));
  }
  return reasons;
});

// =====================================================================================
// STATUS TRANSITION LOGIC
// =====================================================================================

interface StatusAction {
  action: string;
  label: string;
  title: string;
  description: string;
  variant?: 'default' | 'destructive';
  icon?: 'send' | 'check' | 'ban' | 'x' | 'shopping-cart' | 'calendar-plus';
  messageType?: QuotationMessageType;
  blockReasons?: string[];
  showDatePicker?: boolean;
}

interface StatusActionLayout {
  placeOrder: boolean;
  groupActions: StatusAction[];
  dropdownActions: StatusAction[];
}

const statusActions = computed<StatusActionLayout>(() => {
  const status = entityData.value?.status;
  const strict = entityData.value?.settings?.requireConfirmation ?? false;

  // The API refuses every transition on an external quotation
  if (externallyManaged.value) {
    return { placeOrder: false, groupActions: [], dropdownActions: [] };
  }

  const en = { entityKey };

  const extendAction = (description: string): StatusAction => ({
    action: 'extend',
    label: t('orders.extend_quotation'),
    title: t('orders.extend_quotation'),
    description,
    icon: 'calendar-plus',
    showDatePicker: true,
  });

  const cancelAction: StatusAction = {
    action: 'cancel',
    label: t('cancel_entity', en),
    title: t('cancel_entity', en),
    description: t('orders.cancel_quotation_description'),
    icon: 'ban',
  };

  switch (status) {
    // Cancel declines the buyer's request. The API's reject from requested is
    // the buyer withdrawing it, so Studio doesn't offer it.
    case 'requested':
      return {
        placeOrder: false,
        groupActions: [],
        dropdownActions: [cancelAction],
      };

    case 'pending':
      if (strict) {
        return {
          placeOrder: false,
          groupActions: [
            {
              action: 'accept',
              label: t('accept_entity', en),
              title: t('accept_entity', en),
              description: t('orders.accept_quotation_description'),
              icon: 'check',
            },
            {
              action: 'reject',
              label: t('reject_entity', en),
              title: t('reject_entity', en),
              description: t('orders.reject_quotation_description'),
              icon: 'x',
            },
          ],
          dropdownActions: [
            extendAction(t('orders.extend_quotation_description_pending')),
            cancelAction,
          ],
        };
      }
      return {
        placeOrder: true,
        groupActions: [cancelAction],
        dropdownActions: [
          extendAction(t('orders.extend_quotation_description_pending')),
        ],
      };

    case 'expired':
      return {
        placeOrder: false,
        groupActions: [
          extendAction(t('orders.extend_quotation_description_expired')),
        ],
        dropdownActions: [],
      };

    case 'accepted':
      return {
        placeOrder: true,
        groupActions: [
          {
            action: 'confirm',
            label: t('confirm_entity', en),
            title: t('confirm_entity', en),
            description: t('orders.confirm_quotation_description'),
            icon: 'check',
            messageType: 'toCustomer',
          },
        ],
        dropdownActions: [cancelAction],
      };

    case 'confirmed':
      return {
        placeOrder: true,
        groupActions: [cancelAction],
        dropdownActions: [],
      };

    // Terminal: a later version replaced it. The action bar is hidden too.
    case 'revised':
      return { placeOrder: false, groupActions: [], dropdownActions: [] };

    default:
      return { placeOrder: false, groupActions: [], dropdownActions: [] };
  }
});

// Transition dialog state
const transitionDialogOpen = ref(false);
const transitionAction = ref<StatusAction | null>(null);
const transitionLoading = ref(false);

const openTransitionDialog = (action: StatusAction) => {
  transitionAction.value = action;
  transitionDialogOpen.value = true;
};

type QuotationAuthor = Pick<StatusTransitionRequest, 'authorId' | 'authorName'>;

// Without a loaded user a message or status change would go out with no
// author, so it isn't sent. No request is made, so the toast is ours.
const resolveAuthor = async (): Promise<QuotationAuthor | undefined> => {
  if (await userStore.ensureUser()) {
    return { authorId: userStore.userEmail, authorName: userStore.userName };
  }
  toast({
    title: t('error_loading_entity', { entityKey: 'user' }),
    description: t('feedback_error_description'),
    variant: 'negative',
  });
  return undefined;
};

const buildTransitionRequest = (
  author: QuotationAuthor,
  message?: string,
  messageType: QuotationMessageType = 'internal',
): StatusTransitionRequest => {
  const request: StatusTransitionRequest = { ...author };
  if (message) {
    request.message = { type: messageType, message };
  }
  return request;
};

type TransitionMethod = (
  id: string,
  data: StatusTransitionRequest,
) => Promise<void>;

const transitionMethods: Record<string, TransitionMethod> = {
  send: (id, data) => orderApi.quotation.send(id, data),
  accept: (id, data) => orderApi.quotation.accept(id, data),
  reject: (id, data) => orderApi.quotation.reject(id, data),
  confirm: (id, data) => orderApi.quotation.confirm(id, data),
  expire: (id, data) => orderApi.quotation.expire(id, data),
  cancel: (id, data) => orderApi.quotation.cancel(id, data),
  finalize: (id, data) => orderApi.quotation.finalize(id, data),
};

const handleStatusTransition = async (
  action: string,
  message?: string,
  messageType: QuotationMessageType = 'internal',
  validTo?: string,
) => {
  transitionLoading.value = true;
  const author = await resolveAuthor();
  transitionLoading.value = false;
  // The dialog stays open, so its message survives another try
  if (!author) return;

  // Extend uses a dedicated endpoint with validTo in the request body
  if (action === 'extend') {
    if (!validTo) return;
    transitionLoading.value = true;
    try {
      const request: ExtendTransitionRequest = {
        ...buildTransitionRequest(author, message, messageType),
        validTo,
      };
      await orderApi.quotation.extend(entityId.value, request);
      await refreshEntityData.value?.();
      toast({
        title: t(`orders.quotation_transition_success_${action}`),
        variant: 'positive',
      });
    } catch (error) {
      geinsLogError('Failed to extend quotation:', error);
    } finally {
      transitionLoading.value = false;
      transitionDialogOpen.value = false;
    }
    return;
  }

  const method = transitionMethods[action];
  if (!method) return;

  transitionLoading.value = true;
  try {
    const request = buildTransitionRequest(author, message, messageType);

    // Auto-confirm before finalize when requireConfirmation is enabled and status is accepted.
    // Send confirm without a message to avoid duplicate entries in the communications tab.
    if (
      action === 'finalize' &&
      entityData.value?.settings?.requireConfirmation &&
      entityData.value?.status === 'accepted'
    ) {
      const confirmRequest = buildTransitionRequest(
        author,
        undefined,
        messageType,
      );
      const confirmMethod = transitionMethods.confirm;
      if (confirmMethod) {
        await confirmMethod(entityId.value, confirmRequest);
      }
    }

    await method(entityId.value, request);
    if (action === 'send') {
      currentTab.value = 0;
    }
    await refreshEntityData.value?.();
    toast({
      title: t(`orders.quotation_transition_success_${action}`),
      variant: 'positive',
    });
  } catch (error) {
    geinsLogError(`Failed to ${action} quotation:`, error);
    // A revision whose source was answered meanwhile answers 409. Reload, so
    // the send dialog says why; sending again stays safe.
    if (action === 'send' && isRevision.value) {
      await refreshEntityData.value?.();
    }
  } finally {
    transitionLoading.value = false;
    transitionDialogOpen.value = false;
  }
};

// Copy as new draft
const copyLoading = ref(false);
const handleCopy = async () => {
  copyLoading.value = true;
  try {
    const newQuotation = await orderApi.quotation.copy(entityId.value);
    if (newQuotation?._id) {
      toast({ title: t('entity_copied', { entityKey }), variant: 'positive' });
      await router.push(entityEditUrl('quotation', newQuotation._id));
    }
  } catch (error) {
    geinsLogError('Failed to copy quotation:', error);
  } finally {
    copyLoading.value = false;
  }
};

// =====================================================================================
// REVISIONS
// =====================================================================================
const isRevision = computed(
  () => !!entityData.value && isRevisionDraft(entityData.value),
);

const buyerLocked = computed(
  () => !!entityData.value && isRevisionBuyerLocked(entityData.value),
);

// Create offer on a request (the main button), Revise in the ⋯ menu on an
// offer. While the chain has a draft, both open it instead.
const reviseAction = computed(() => {
  const quotation = entityData.value;
  if (!quotation || !canReviseQuotation(quotation)) return null;
  const draft = openRevisionDraft(quotation);
  const primary = quotation.status === 'requested';
  if (draft) {
    return {
      primary,
      label: t('orders.open_revision_draft', { version: draft.revision }),
    };
  }
  return {
    primary,
    label: primary
      ? t('orders.create_offer')
      : t('revise_entity', { entityKey }),
  };
});

// The sent layout's ⋯ menu; without it, its items show as buttons
const hasActionMenu = computed(
  () =>
    statusActions.value.groupActions.length > 0 ||
    statusActions.value.dropdownActions.length > 0 ||
    (!!reviseAction.value && !reviseAction.value.primary),
);

const openQuotation = (id: string) =>
  router.push(entityEditUrl('quotation', id));

const reviseLoading = ref(false);
const handleRevise = async () => {
  const quotation = entityData.value;
  if (!quotation) return;
  const draft = openRevisionDraft(quotation);
  if (draft) {
    await openQuotation(draft.quotationId);
    return;
  }

  reviseLoading.value = true;
  try {
    // Toast suppressed: a draft started since this page loaded isn't an
    // error (the route refuses a second one), and a 404 gets a Copy action.
    const revision = await orderApi.quotation.revise(entityId.value, {
      suppressErrorToast: true,
    });
    toast({
      title: t('entity_created', { entityKey: 'draft' }),
      variant: 'positive',
    });
    await openQuotation(revision._id);
  } catch (error) {
    geinsLogError('Failed to revise quotation:', error);
    const latest = await orderApi.quotation
      .get(entityId.value, { fields: ['revisions'] })
      .catch(() => undefined);
    const started = latest && openRevisionDraft(latest);
    if (started) {
      await openQuotation(started.quotationId);
      return;
    }
    const apiError = error as GeinsApiError;
    // 404: the buyer has left the company, so only a copy can answer
    const copyAction =
      apiError.status === 404
        ? () =>
            h(
              ToastAction,
              { altText: t('orders.copy_as_new_draft'), onClick: handleCopy },
              () => t('orders.copy_as_new_draft'),
            )
        : undefined;
    void showGlobalErrorToast(
      apiError,
      {},
      { action: 'revising', entity: 'quotation' },
      copyAction,
    );
  } finally {
    reviseLoading.value = false;
  }
};

// Discard draft: deletes a revision draft and returns to the version it
// would have replaced, which isn't changed
const discardDialogOpen = ref(false);
const discarding = ref(false);
const discardDescription = computed(() => {
  const quotation = entityData.value;
  const source = quotation?.revisions?.find(
    (version: QuotationRevision) =>
      version.quotationId === quotation.revisionOf?.quotationId,
  );
  return t('orders.discard_draft_description', {
    version: quotation?.revision ?? '',
    source: source?.revision ?? '',
  });
});
const confirmDiscard = async () => {
  const sourceId = entityData.value?.revisionOf?.quotationId;
  discarding.value = true;
  const discarded = await deleteEntity();
  discarding.value = false;
  discardDialogOpen.value = false;
  if (!discarded || !sourceId) return;
  // The draft is gone, so its unsaved edits are too: the same-route guard
  // mustn't ask about them on the way to the source
  cancelPendingFormSync();
  setOriginalSavedData();
  await openQuotation(sourceId);
};

// =====================================================================================
// MESSAGE CRUD
// =====================================================================================
const messageLoading = ref(false);
const messageEditLoading = ref(false);
const messageSendSuccessCount = ref(0);

const handleSendMessage = async (
  type: QuotationMessageType,
  message: string,
  answerRef?: string,
) => {
  messageLoading.value = true;
  try {
    // The compose box keeps its text, since only a sent message clears it
    const author = await resolveAuthor();
    if (!author) return;
    await orderApi.quotation.createMessage(entityId.value, {
      type,
      ...author,
      message,
      ...(answerRef ? { answerRef } : {}),
    });
    await refreshEntityData.value?.();
    messageSendSuccessCount.value++;
    toast({
      title: t('entity_sent', { entityKey: 'message' }),
      variant: 'positive',
    });
  } catch (error) {
    geinsLogError('Failed to create message:', error);
  } finally {
    messageLoading.value = false;
  }
};

const handleEditMessage = async (messageId: string, newText: string) => {
  messageEditLoading.value = true;
  try {
    await orderApi.quotation.updateMessage(messageId, { message: newText });
    await refreshEntityData.value?.();
    toast({ title: t('entity_updated'), variant: 'positive' });
  } catch (error) {
    geinsLogError('Failed to update message:', error);
  } finally {
    messageEditLoading.value = false;
  }
};

const handleDeleteMessage = async (messageId: string) => {
  try {
    await orderApi.quotation.deleteMessage(messageId);
    await refreshEntityData.value?.();
    toast({
      title: t('entity_deleted', { entityKey: 'message' }),
      variant: 'positive',
    });
  } catch (error) {
    geinsLogError('Failed to delete message:', error);
  }
};

// =====================================================================================
// CHANGE OUR REFERENCE (sent mode)
// =====================================================================================
const ourReferencePanelOpen = ref(false);
const ourReferenceText = ref('');
const savingOurReference = ref(false);

const ourReferenceChangeable = computed(
  () => !!entityData.value && canChangeOurReference(entityData.value),
);
const ourReferenceChanged = computed(
  () =>
    ourReferenceRequest(ourReferenceText.value).ourReferenceName !== undefined,
);

const openOurReferencePanel = () => {
  ourReferenceText.value = currentOurReference.value;
  ourReferencePanelOpen.value = true;
  // Only a draft loads the suggestions with the page
  if (!salesRepOptions.value.length) {
    loadSalesRepOptions(selectedCompanyId.value);
  }
};

// Only this field goes out: a full update of a sent quotation would reset the
// buyer's checkout choices
const saveOurReference = async () => {
  savingOurReference.value = true;
  try {
    await orderApi.quotation.update(
      entityId.value,
      ourReferenceRequest(ourReferenceText.value),
    );
    await refreshEntityData.value?.();
    ourReferencePanelOpen.value = false;
    toast({
      title: t('entity_updated', { entityKey: 'our_reference' }),
      variant: 'positive',
    });
  } catch (error) {
    geinsLogError('Failed to update our reference:', error);
  } finally {
    savingOurReference.value = false;
  }
};

// Read-only columns for sent mode items table
const sentModeSkuColumns = computed<ColumnDef<QuotationProductRow>[]>(() => {
  if (quotationProductRows.value.length === 0) return [];

  const columns = getColumns(quotationProductRows.value, {
    sortable: false,
    includeColumns: [
      'product',
      'skuId',
      'quantity',
      'price',
      'priceListPrice',
      'quotationPrice',
      'rowTotal',
    ],
    columnTitles: {
      product: t('product'),
      skuId: t('orders.sku_id'),
      quantity: t('quantity'),
      price: t('orders.base_price'),
      priceListPrice: t('orders.price_list_price'),
      quotationPrice: t('orders.quotation_price'),
      rowTotal: t('orders.row_total'),
    },
    columnTypes: {
      product: 'product',
      skuId: 'default',
      quantity: 'default',
      price: 'currency',
      priceListPrice: 'currency',
      quotationPrice: 'currency',
      rowTotal: 'currency',
    },
  });

  return orderAndFilterColumns(columns, [
    'product',
    'skuId',
    'quantity',
    'price',
    'priceListPrice',
    'quotationPrice',
    'rowTotal',
  ]);
});

// =====================================================================================
// SUMMARY DATA
// =====================================================================================
const companySummary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];

  if (selectedAccountName.value) {
    const companyId = selectedCompanyId.value;
    dataList.push({
      label: t('company'),
      value: selectedAccountName.value,
      ...(companyId && {
        displayType: DataItemDisplayType.Link,
        href: entityEditUrl('company', companyId),
        target: '_blank',
      }),
    });
  }
  if (!createMode.value && selectedCompany.value?.vatNumber) {
    dataList.push({
      label: t('customers.vat_number'),
      value: selectedCompany.value.vatNumber,
    });
  }

  // The edit view lists the owner with the quotation; the create step keeps it here
  if (createMode.value && currentOwnerName.value) {
    dataList.push({
      label: t('owner'),
      value: currentOwnerName.value,
    });
  }
  if (createMode.value && currentOurReference.value) {
    dataList.push({
      label: t('our_reference'),
      value: currentOurReference.value,
    });
  }

  if (currentBuyerName.value) {
    dataList.push({
      label: t('buyer'),
      value: currentBuyerName.value,
    });
  }
  return dataList;
});

const summary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];
  const quotation = entityData.value;
  if (!quotation) return dataList;

  const formValues = form.values.details;
  // In sent mode, VeeValidate clears form values when fields unmount.
  // Use entityData (from reshapeEntityData) as the primary source to stay correct in all modes.
  const summaryName = quotation.name || formValues?.name;
  const summaryExpirationDate = quotation.validTo || formValues?.expirationDate;
  const { externalReference, revision, revisionOf, validFrom, orderId } =
    quotation;

  if (summaryName) {
    dataList.push({ label: t('name'), value: summaryName });
  }
  if (createMode.value) {
    dataList.push(...companySummary.value);
  } else {
    dataList.push({
      label: t('ref_number'),
      value: quotation.quotationNumber,
      displayType: DataItemDisplayType.Copy,
    });
    if (externalReference?.number) {
      dataList.push({
        label: t('orders.external_quotation_number'),
        value: externalReference.number,
        displayType: DataItemDisplayType.Copy,
      });
    }
    if (revision !== undefined) {
      dataList.push({
        label: t('version'),
        value: t('orders.version_tag', { version: revisionSuffix(revision) }),
      });
    }
    if (revisionOf) {
      dataList.push({
        label: t('orders.revision_of'),
        value: revisionOf.quotationNumber,
        displayType: DataItemDisplayType.Link,
        href: entityEditUrl('quotation', revisionOf.quotationId),
      });
    }
    if (replacedBy.value) {
      dataList.push({
        label: t('orders.replaced_by_label'),
        value: replacedBy.value.quotationNumber,
        displayType: DataItemDisplayType.Link,
        href: entityEditUrl('quotation', replacedBy.value.quotationId),
      });
    }
    if (currentOwnerName.value) {
      dataList.push({ label: t('owner'), value: currentOwnerName.value });
    }
    if (currentOurReference.value) {
      dataList.push({
        label: t('our_reference'),
        value: currentOurReference.value,
      });
    }
  }
  if (availableChannels.value.length > 1 && displayChannel.value) {
    dataList.push({
      label: t('channel'),
      value: displayChannel.value.name,
    });
  }
  if (displayMarketLabel.value) {
    dataList.push({
      label: t('market'),
      value: displayMarketLabel.value,
    });
  }
  // Only a sent quotation has `validFrom`: a buyer's request never was
  if (sentMode.value && validFrom) {
    dataList.push({ label: t('orders.sent_on'), value: formatDate(validFrom) });
  }
  if (summaryExpirationDate) {
    dataList.push({
      label: t('expiration_date'),
      value: formatDate(summaryExpirationDate),
    });
  }
  // `orderId` is the customer-facing order number; `orderPublicId` is a lookup
  // UUID for the portal, never shown. Plain text until Studio has an order page.
  if (!createMode.value && orderId) {
    dataList.push({ label: t('orders.order_number'), value: orderId });
  }
  if (!createMode.value && externalReference?.orderNumber) {
    dataList.push({
      label: t('orders.external_order_number'),
      value: externalReference.orderNumber,
      displayType: DataItemDisplayType.Copy,
    });
  }

  return dataList;
});

const productsSummary = computed<DataItem[]>(() => {
  const dataList: DataItem[] = [];
  const priceLists = selectedCompany.value?.priceLists;

  if (!priceLists?.length || quotationProductRows.value.length === 0) {
    return dataList;
  }

  if (!createMode.value && displayItems.value.length > 0) {
    dataList.push({
      label: t('product', displayItems.value.length),
      value: t(
        'nr_of_entity',
        { entityKey: 'product', count: displayItems.value.length },
        displayItems.value.length,
      ),
    });
  }

  dataList.push({
    label: t('orders.price_lists_applied'),
    value: priceLists.map((pl) => pl._id),
    names: priceLists.map((pl) => pl.name),
    entityKey: 'price_list',
    displayType: DataItemDisplayType.Array,
  });

  return dataList;
});

// Who sold it, as saved at the sale: names aren't looked up again
const salesSummary = computed<DataItem[]>(() => {
  const sales = entityData.value?.sales;
  const fields = [
    ['organization', 'sales_organisation'],
    ['rep', 'sales_rep'],
    ['district', 'district'],
  ] as const;
  return fields.map(([field, label]) => {
    const entry = quotationSalesEntry(sales, field);
    const value =
      entry.state === 'recorded'
        ? entry.name
        : t(entry.state === 'none' ? 'orders.no_district' : 'not_recorded');
    return { label: t(label), value };
  });
});

const settingsSummary = ref<DataItem[]>([]);

const quotationStatus = computed<QuotationStatus>(
  () => entityData.value?.status || 'draft',
);

const answeredRequest = computed(
  () => !!entityData.value && isAnsweredRequest(entityData.value),
);

// A buyer's request answered by an offer keeps `revised`, under its own label
const statusLabel = computed(() =>
  answeredRequest.value ? t('orders.answered_request') : undefined,
);

// Every version in the chain, newest first; each one is its own quotation
const versionChain = computed(() => entityData.value?.revisions ?? []);
const replacedVersion = computed(
  () => !!entityData.value && isReplacedVersion(entityData.value),
);
const replacedBy = computed(() =>
  entityData.value ? replacingVersion(entityData.value) : undefined,
);
// The thread spans the chain; each message names the version it was written on
const messageRevisions = computed(() =>
  entityData.value ? revisionsByNumber(entityData.value) : {},
);

const workflowStartStatus = computed(() =>
  quotationStatus.value === 'requested' || answeredRequest.value
    ? 'requested'
    : 'draft',
);

const { summaryProps } = useEntityEditSummary({
  createMode,
  formTouched,
  summary,
  settingsSummary,
  entityKey,
  entityLiveStatus,
  showActiveStatus: false,
  status: quotationStatus,
  statusLabel,
});

definePageMeta({
  layout: 'default',
});
</script>

<template>
  <DialogUnsavedChanges
    v-model:open="unsavedChangesDialogOpen"
    :entity-key="entityKey"
    :loading="loading"
    @confirm="confirmLeave"
  />
  <DialogDelete
    v-model:open="deleteDialogOpen"
    :entity-key="entityKey"
    :loading="deleting"
    @confirm="confirmDelete"
  />
  <DialogDelete
    v-model:open="discardDialogOpen"
    :entity-key="entityKey"
    :loading="discarding"
    :title="$t('orders.discard_draft')"
    :description="discardDescription"
    :confirm-label="$t('orders.discard_draft')"
    @confirm="confirmDiscard"
  />
  <QuotationDialogStatusTransition
    v-if="transitionAction"
    v-model:open="transitionDialogOpen"
    :action="transitionAction.label"
    :title="transitionAction.title"
    :description="transitionAction.description"
    :loading="transitionLoading"
    :variant="transitionAction.variant || 'default'"
    :icon="transitionAction.icon"
    :default-message-type="transitionAction.messageType"
    :block-reasons="transitionAction.blockReasons"
    :show-date-picker="transitionAction.showDatePicker"
    :date-picker-label="$t('orders.new_expiration_date')"
    @confirm="
      (
        msg: string | undefined,
        msgType: QuotationMessageType,
        validTo?: string,
      ) =>
        handleStatusTransition(transitionAction!.action, msg, msgType, validTo)
    "
  />
  <PanelEdit
    v-model:open="ourReferencePanelOpen"
    width="narrow"
    :title="$t('change_entity', { entityKey: 'our_reference' })"
    :description="$t('orders.change_our_reference_description')"
    entity-key="our_reference"
    :dirty="ourReferenceChanged"
    :loading="savingOurReference"
    :save-disabled="!ourReferenceChanged"
    :save-label="$t('update_entity', { entityKey: 'our_reference' })"
    @save="saveOurReference"
  >
    <div class="space-y-2">
      <Label for="quotation-our-reference">{{ $t('our_reference') }}</Label>
      <FormInputCombobox
        id="quotation-our-reference"
        v-model="ourReferenceText"
        aria-describedby="quotation-our-reference-description"
        :data-set="salesRepOptions"
        entity-key="our_reference"
        :heading="$t('orders.existing_sales_reps')"
        :placeholder="$t('our_reference')"
        :maxlength="QUOTATION_OUR_REFERENCE_MAX_LENGTH"
      >
        <template #item="{ item }">
          <span class="truncate">{{ item.name }}</span>
          <span
            v-if="item.organizationName"
            class="text-muted-foreground truncate text-xs"
          >
            {{ item.organizationName }}
          </span>
        </template>
      </FormInputCombobox>
      <p
        id="quotation-our-reference-description"
        class="text-muted-foreground pl-1.5 text-xs"
      >
        {{ $t('orders.quotation_owner_description') }}
      </p>
    </div>
  </PanelEdit>
  <ContentEditWrap
    :entity-key="entityKey"
    :entity-id="entityId"
    :create-mode="createMode"
    :show-sidebar="showSidebar"
  >
    <template #header>
      <ContentHeader :title="entityPageTitle" :entity-key="entityKey">
        <ContentActionBar>
          <QuotationVersionSelect
            v-if="versionChain.length > 1"
            :revisions="versionChain"
            :quotation-id="entityId"
          />
          <!-- DRAFT MODE actions -->
          <template v-if="!createMode && !sentMode">
            <ButtonIcon
              icon="save"
              :loading="loading"
              :disabled="!hasUnsavedChanges || loading || fetchingData"
              @click="handleSave"
            >
              {{ $t('save_entity', { entityKey: 'draft' }) }}
            </ButtonIcon>
            <ButtonGroup>
              <ButtonIcon
                variant="secondary"
                icon="send"
                :disabled="loading"
                @click="
                  openTransitionDialog({
                    action: 'send',
                    label: $t('send_entity', { entityKey }),
                    title: $t('send_entity', { entityKey }),
                    description: form.values.details.requireConfirmation
                      ? $t(
                          'orders.send_quotation_description_require_confirmation',
                        )
                      : $t('orders.send_quotation_description'),
                    icon: 'send',
                    messageType: 'toCustomer',
                    blockReasons: sendBlockReasons,
                  })
                "
              >
                {{ $t('send_entity', { entityKey }) }}
              </ButtonIcon>
              <DropdownMenu>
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
                  <DropdownMenuItem :disabled="copyLoading" @click="handleCopy">
                    <LucideCopy class="mr-2 size-4" />
                    <span>{{ $t('orders.copy_as_new_draft') }}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    v-if="isRevision"
                    @click="discardDialogOpen = true"
                  >
                    <LucideTrash class="mr-2 size-4" />
                    <span>{{ $t('orders.discard_draft') }}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem v-else @click="openDeleteDialog">
                    <LucideTrash class="mr-2 size-4" />
                    <span>{{ $t('delete_entity', { entityKey }) }}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </ButtonGroup>
          </template>

          <!-- SENT MODE actions; a revised version has none at all -->
          <template v-if="sentMode && quotationStatus !== 'revised'">
            <Button
              v-if="statusActions.placeOrder"
              @click="
                openTransitionDialog({
                  action: 'finalize',
                  label: $t('orders.place_order'),
                  title: $t('orders.place_order'),
                  description: $t('orders.place_order_description'),
                  icon: 'shopping-cart',
                })
              "
            >
              <LucideShoppingCart class="mr-2 size-4" />
              {{ $t('orders.place_order') }}
            </Button>
            <ButtonIcon
              v-if="reviseAction?.primary"
              icon="FilePen"
              :loading="reviseLoading"
              @click="handleRevise"
            >
              {{ reviseAction.label }}
            </ButtonIcon>
            <ButtonGroup>
              <Button
                v-for="action in statusActions.groupActions"
                :key="action.action"
                variant="secondary"
                @click="openTransitionDialog(action)"
              >
                <LucideCheck
                  v-if="action.icon === 'check'"
                  class="mr-2 size-4"
                />
                <LucideBan v-if="action.icon === 'ban'" class="mr-2 size-4" />
                <LucideX v-if="action.icon === 'x'" class="mr-2 size-4" />
                <LucideCalendarPlus
                  v-if="action.icon === 'calendar-plus'"
                  class="mr-2 size-4"
                />
                {{ action.label }}
              </Button>
              <DropdownMenu v-if="hasActionMenu">
                <DropdownMenuTrigger as-child>
                  <Button size="icon" variant="secondary">
                    <LucideLoaderCircle
                      v-if="reviseLoading"
                      class="size-3.5 animate-spin"
                    />
                    <LucideMoreHorizontal v-else class="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem
                    v-if="reviseAction && !reviseAction.primary"
                    :disabled="reviseLoading"
                    @click="handleRevise"
                  >
                    <LucideFilePen class="mr-2 size-4" />
                    {{ reviseAction.label }}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-for="action in statusActions.dropdownActions"
                    :key="action.action"
                    @click="openTransitionDialog(action)"
                  >
                    <LucideCheck
                      v-if="action.icon === 'check'"
                      class="mr-2 size-4"
                    />
                    <LucideBan
                      v-if="action.icon === 'ban'"
                      class="mr-2 size-4"
                    />
                    <LucideCalendarPlus
                      v-if="action.icon === 'calendar-plus'"
                      class="mr-2 size-4"
                    />
                    {{ action.label }}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator
                    v-if="
                      (reviseAction && !reviseAction.primary) ||
                      statusActions.dropdownActions.length
                    "
                  />
                  <DropdownMenuItem as-child>
                    <NuxtLink :to="newEntityUrl">
                      <LucidePlus class="mr-2 size-4" />
                      <span>{{ $t('new_entity', { entityKey }) }}</span>
                    </NuxtLink>
                  </DropdownMenuItem>
                  <DropdownMenuItem :disabled="copyLoading" @click="handleCopy">
                    <LucideCopy class="mr-2 size-4" />
                    <span>{{ $t('orders.copy_as_new_draft') }}</span>
                  </DropdownMenuItem>
                  <template v-if="canDelete">
                    <DropdownMenuSeparator />
                    <DropdownMenuItem @click="openDeleteDialog">
                      <LucideTrash class="mr-2 size-4" />
                      <span>{{ $t('delete_entity', { entityKey }) }}</span>
                    </DropdownMenuItem>
                  </template>
                </DropdownMenuContent>
              </DropdownMenu>
              <template v-else>
                <Button variant="secondary" as-child>
                  <NuxtLink :to="newEntityUrl">
                    <LucidePlus class="mr-2 size-4" />
                    <span>{{ $t('new_entity', { entityKey }) }}</span>
                  </NuxtLink>
                </Button>
                <Button
                  :disabled="copyLoading"
                  variant="secondary"
                  @click="handleCopy"
                >
                  <LucideCopy class="mr-2 size-4" />
                  {{ $t('orders.copy_as_new_draft') }}
                </Button>
                <Button
                  v-if="canDelete"
                  variant="secondary"
                  @click="openDeleteDialog"
                >
                  <LucideTrash class="mr-2 size-4" />
                  {{ $t('delete_entity', { entityKey }) }}
                </Button>
              </template>
            </ButtonGroup>
          </template>
        </ContentActionBar>
        <template v-if="!createMode" #tabs>
          <ContentEditTabs v-model:current-tab="currentTab" :tabs="tabs" />
        </template>
        <template v-if="!createMode && !sentMode" #changes>
          <ContentEditHasChanges
            :changes="hasUnsavedChanges && !fetchingData"
          />
        </template>
      </ContentHeader>
    </template>
    <form
      :class="{ 'pointer-events-none opacity-60': fetchingData }"
      @submit.prevent
    >
      <ContentEditMain
        v-model:current-tab="currentTab"
        v-model:show-sidebar="showSidebar"
        :entity-key="entityKey"
        :entity-id="entityId"
        :entity-page-title="entityPageTitle"
        :new-entity-url="newEntityUrl"
        :entity-list-url="entityListUrl"
        :entity-live-status="entityLiveStatus"
        :create-mode="createMode"
        :has-unsaved-changes="hasUnsavedChanges"
        :tabs="tabs"
        @validate-on-change="validateOnChange"
      >
        <!-- TAB 0: GENERAL -->
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 0"
            :key="`tab-${currentTab}`"
          >
            <!-- ========== CREATE MODE ========== -->
            <template v-if="createMode">
              <ContentEditCard
                :create-mode="createMode"
                :title="$t('entity_details', { entityKey })"
                :description="$t('orders.quotation_create_description')"
              >
                <FormGridWrap>
                  <FormGrid design="1+1">
                    <FormField v-slot="{ componentField }" name="details.name">
                      <FormItem>
                        <FormLabel>
                          {{ $t('entity_name', { entityKey }) }}
                        </FormLabel>
                        <FormControl>
                          <Input
                            v-bind="componentField"
                            :placeholder="$t('entity_name', { entityKey })"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1">
                    <FormField
                      v-slot="{ componentField }"
                      name="details.accountId"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('customer') }}</FormLabel>
                        <FormControl>
                          <Select v-bind="componentField">
                            <SelectTrigger>
                              <SelectValue
                                :placeholder="
                                  $t('select_entity', { entityKey: 'company' })
                                "
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem
                                v-for="company in companies.filter(
                                  (c) => c.active,
                                )"
                                :key="company._id"
                                :value="company._id"
                              >
                                {{ company.name }}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormDescription>
                          {{ $t('form.cannot_be_changed') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1+1">
                    <FormField v-slot="{ componentField }" name="details.owner">
                      <FormItem>
                        <FormLabel>
                          {{ $t('orders.quotation_owner') }}
                        </FormLabel>
                        <FormControl>
                          <FormInputCombobox
                            v-bind="componentField"
                            :data-set="ownerOptions"
                            entity-key="owner"
                            :heading="$t('orders.existing_sales_reps')"
                            :placeholder="$t('orders.quotation_owner')"
                            :maxlength="QUOTATION_OWNER_NAME_MAX_LENGTH"
                            :disabled="!selectedCompanyId"
                            @select="selectOwner"
                          >
                            <template #item="{ item }">
                              <span class="truncate">{{ item.name }}</span>
                              <span
                                v-if="item.organizationName"
                                class="text-muted-foreground truncate text-xs"
                              >
                                {{ item.organizationName }}
                              </span>
                            </template>
                          </FormInputCombobox>
                        </FormControl>
                        <FormDescription>
                          {{ $t('orders.quotation_owner_description') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>

                    <FormField
                      v-slot="{ componentField }"
                      name="details.buyerId"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('buyer') }}</FormLabel>
                        <FormControl>
                          <Select
                            v-bind="componentField"
                            :disabled="
                              !selectedCompanyId || availableBuyers.length === 0
                            "
                          >
                            <SelectTrigger>
                              <SelectValue
                                :placeholder="
                                  $t('select_entity', { entityKey: 'buyer' })
                                "
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem
                                v-for="buyer in availableBuyers"
                                :key="buyer._id"
                                :value="buyer._id"
                              >
                                {{ fullName(buyer) }}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1+1">
                    <FormField
                      v-slot="{ componentField }"
                      name="details.ourReference"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('our_reference') }}</FormLabel>
                        <FormControl>
                          <FormInputCombobox
                            v-bind="componentField"
                            :data-set="salesRepOptions"
                            entity-key="our_reference"
                            :heading="$t('orders.existing_sales_reps')"
                            :placeholder="$t('our_reference')"
                            :maxlength="QUOTATION_OUR_REFERENCE_MAX_LENGTH"
                            :disabled="!selectedCompanyId"
                          >
                            <template #item="{ item }">
                              <span class="truncate">{{ item.name }}</span>
                              <span
                                v-if="item.organizationName"
                                class="text-muted-foreground truncate text-xs"
                              >
                                {{ item.organizationName }}
                              </span>
                            </template>
                          </FormInputCombobox>
                        </FormControl>
                        <FormDescription>
                          {{ $t('orders.quotation_owner_description') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid
                    :design="
                      (selectedCompany?.channels?.length ?? 0) > 1 ? '1+1' : '1'
                    "
                  >
                    <FormField
                      v-if="(selectedCompany?.channels?.length ?? 0) > 1"
                      key="details.channelId"
                      v-slot="{ componentField }"
                      name="details.channelId"
                      keep-value
                    >
                      <FormItem>
                        <FormLabel>{{ $t('channel') }}</FormLabel>
                        <FormControl>
                          <Select
                            v-bind="componentField"
                            :disabled="!selectedCompanyId"
                          >
                            <SelectTrigger>
                              <SelectValue
                                :placeholder="
                                  $t('select_entity', { entityKey: 'channel' })
                                "
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem
                                v-for="channel in availableChannels"
                                :key="channel._id"
                                :value="channel._id"
                              >
                                {{ channel.name }}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormDescription>
                          {{ $t('form.cannot_be_changed') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                    <FormField key="details.marketId" name="details.marketId">
                      <FormItem>
                        <FormLabel>{{ $t('market') }}</FormLabel>
                        <FormControl>
                          <FormInputMarketSelect
                            v-model="marketIdModel"
                            :data-set="availableMarkets"
                            :disabled="isMarketDisabled"
                          />
                        </FormControl>
                        <FormDescription>
                          {{ $t('form.cannot_be_changed') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                </FormGridWrap>
              </ContentEditCard>

              <div class="flex flex-row justify-end gap-4">
                <Button variant="secondary" as-child>
                  <NuxtLink :to="entityListUrl">
                    {{ $t('cancel') }}
                  </NuxtLink>
                </Button>
                <Button
                  type="submit"
                  :loading="loading"
                  :disabled="!formValid || loading"
                  @click="createEntity"
                >
                  {{ $t('create_entity', { entityKey }) }}
                </Button>
              </div>
            </template>

            <!-- ========== SENT MODE (read-only) ========== -->
            <template v-else-if="sentMode">
              <QuotationReplacedNotice
                v-if="replacedBy"
                :quotation-number="entityData.quotationNumber"
                :replaced-by="replacedBy"
                :request="answeredRequest"
              />
              <!-- Quotation Details (read-only) -->
              <ContentEditCard
                :create-mode="false"
                :title="$t('entity_details', { entityKey })"
              >
                <div class="space-y-4">
                  <div class="grid grid-cols-2 gap-4">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('entity_name', { entityKey }) }}
                      </p>
                      <p class="text-sm">
                        {{ entityData?.name || '-' }}
                      </p>
                    </div>
                    <div>
                      <template
                        v-if="
                          quotationStatus === 'pending' ||
                          quotationStatus === 'expired'
                        "
                      >
                        <p
                          class="text-muted-foreground mb-1 text-xs font-medium"
                        >
                          {{ $t('expiration_date') }}
                        </p>
                        <p
                          :class="
                            cn(
                              'text-sm',
                              quotationStatus === 'expired' &&
                                entityData?.validTo
                                ? 'text-destructive'
                                : '',
                            )
                          "
                        >
                          {{
                            entityData?.validTo
                              ? formatDate(entityData.validTo)
                              : $t('orders.no_expiration_date')
                          }}
                        </p>
                      </template>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('orders.quotation_owner') }}
                      </p>
                      <p class="text-sm">
                        <Skeleton v-if="fetchingData" class="h-5 w-32" />
                        <template v-else>
                          {{ currentOwnerName || '-' }}
                        </template>
                      </p>
                    </div>
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('orders.payment_terms') }}
                      </p>
                      <p class="text-sm">
                        <Skeleton v-if="fetchingData" class="h-5 w-32" />
                        <template v-else>
                          {{ entityData?.terms || '-' }}
                        </template>
                      </p>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('our_reference') }}
                      </p>
                      <div class="flex items-center gap-2 text-sm">
                        <Skeleton v-if="fetchingData" class="h-5 w-32" />
                        <template v-else>
                          <span class="min-w-0 break-words">
                            {{ currentOurReference || '-' }}
                          </span>
                          <Button
                            v-if="ourReferenceChangeable"
                            variant="link"
                            size="sm"
                            class="h-auto"
                            @click="openOurReferencePanel"
                          >
                            {{ $t('change') }}
                          </Button>
                        </template>
                      </div>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('ref_number') }}
                      </p>
                      <p class="text-sm">
                        {{ entityData?.quotationNumber || '-' }}
                      </p>
                    </div>
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('status') }}
                      </p>
                      <StatusBadge
                        :status="quotationStatus"
                        :label="statusLabel"
                      />
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-4 border-t pt-4">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('orders.sent_on') }}
                      </p>
                      <p class="text-sm">
                        {{
                          entityData?.validFrom
                            ? formatDate(entityData.validFrom)
                            : '-'
                        }}
                      </p>
                    </div>
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('orders.modified_at') }}
                      </p>
                      <p class="text-sm">
                        {{
                          entityData?.modifiedAt
                            ? formatDate(entityData.modifiedAt)
                            : '-'
                        }}
                      </p>
                    </div>
                  </div>
                  <div :class="cn('grid grid-cols-2 gap-4 border-t pt-4')">
                    <div>
                      <p class="text-muted-foreground mb-1 text-xs font-medium">
                        {{ $t('market') }}
                      </p>
                      <p class="text-sm">
                        <Skeleton v-if="fetchingData" class="h-5 w-32" />
                        <template v-else>
                          {{ displayMarketLabel || '-' }}
                        </template>
                      </p>
                    </div>
                    <div>
                      <div class="mb-1 flex items-center gap-1.5">
                        <p class="text-muted-foreground text-xs font-medium">
                          {{ $t('orders.require_confirmation') }}
                        </p>
                        <QuotationWorkflowInfo
                          :require-confirmation="
                            entityData?.settings?.requireConfirmation
                          "
                          :start-status="workflowStartStatus"
                        />
                      </div>
                      <p class="text-sm">
                        {{
                          entityData?.settings?.requireConfirmation
                            ? $t('yes')
                            : $t('no')
                        }}
                      </p>
                    </div>
                  </div>
                </div>
              </ContentEditCard>

              <QuotationRequestDetails
                v-if="entityData?.request"
                :request="entityData.request"
              />
              <QuotationOrderDetailsCard
                v-else
                :order-details="storedOrderDetails"
              />

              <!-- Customer (read-only, no Change button) -->
              <ContentEditCard :create-mode="false" :title="$t('customer')">
                <QuotationCustomerDisplay
                  :company-name="selectedCompany?.name"
                  :vat-number="selectedCompany?.vatNumber"
                  :billing-address="billingAddress"
                  :shipping-address="shippingAddress"
                  :buyer-name="currentBuyerName"
                  :approved-at="entityData?.customer?.approvedAt"
                  :rejected-at="entityData?.customer?.rejectedAt"
                  :loading="fetchingData"
                />
              </ContentEditCard>

              <!-- Items & Summary -->
              <ContentEditCard
                :create-mode="false"
                :title="$t('orders.items_and_summary')"
              >
                <template v-if="!loadingProducts">
                  <div
                    v-if="selectedCompany?.priceLists?.length"
                    class="dark:bg-input mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5"
                  >
                    <span class="text-primary text-xs font-medium">
                      {{ $t('orders.price_lists_applied') }}:
                    </span>
                    <NuxtLink
                      v-for="pl in selectedCompany.priceLists"
                      :key="pl._id"
                      :to="entityEditUrl('price_list', pl._id)"
                      target="_blank"
                      :class="
                        cn(
                          'bg-secondary dark:bg-card dark:hover:border-primary/50 data-[state=active]:ring-ring ring-offset-background hover:bg-muted/80 flex h-6 items-center rounded-md border px-2 py-0.5 text-sm transition-colors data-[state=active]:ring-2 data-[state=active]:ring-offset-2 dark:h-7',
                        )
                      "
                    >
                      {{ pl.name }}
                      <LucideExternalLink class="ml-1.5 size-3" />
                    </NuxtLink>
                  </div>
                  <TableView
                    :columns="sentModeSkuColumns"
                    :data="quotationProductRows"
                    entity-key="product"
                    :mode="TableMode.Minimal"
                    :empty-description="
                      t(
                        'empty_description_not_added',
                        {
                          entityKey: 'product',
                        },
                        2,
                      )
                    "
                    :page-size="10"
                  />
                  <ContentPriceSummary
                    v-if="quotationTotal && displayItems.length"
                    class="mx-3"
                    :total="quotationTotal"
                    :currency="entityData?.currency || ''"
                  />
                </template>
                <template v-else>
                  <div class="flex items-center justify-center py-8">
                    <LucideLoader2
                      class="text-muted-foreground size-6 animate-spin"
                    />
                  </div>
                </template>
              </ContentEditCard>
            </template>

            <!-- ========== EDIT MODE (draft) ========== -->
            <template v-else>
              <!-- Quotation Details -->
              <ContentEditCard
                :create-mode="false"
                :title="$t('entity_details', { entityKey })"
                :description="$t('orders.quotation_edit_description')"
              >
                <FormGridWrap>
                  <FormGrid design="1+1">
                    <FormField v-slot="{ componentField }" name="details.name">
                      <FormItem>
                        <FormLabel>
                          {{ $t('entity_name', { entityKey }) }}
                        </FormLabel>
                        <FormControl>
                          <Input
                            v-bind="componentField"
                            :placeholder="$t('entity_name', { entityKey })"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                    <FormField
                      v-slot="{ componentField }"
                      name="details.expirationDate"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('expiration_date') }}</FormLabel>
                        <FormControl>
                          <FormInputDate
                            v-bind="componentField"
                            :placeholder="$t('expiration_date')"
                            :min-value="today(getLocalTimeZone())"
                            allow-clear
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1+1">
                    <FormField v-slot="{ componentField }" name="details.owner">
                      <FormItem>
                        <FormLabel>
                          {{ $t('orders.quotation_owner') }}
                        </FormLabel>
                        <FormControl>
                          <FormInputCombobox
                            v-bind="componentField"
                            :data-set="ownerOptions"
                            entity-key="owner"
                            :heading="$t('orders.existing_sales_reps')"
                            :placeholder="$t('orders.quotation_owner')"
                            :maxlength="QUOTATION_OWNER_NAME_MAX_LENGTH"
                            @select="selectOwner"
                          >
                            <template #item="{ item }">
                              <span class="truncate">{{ item.name }}</span>
                              <span
                                v-if="item.organizationName"
                                class="text-muted-foreground truncate text-xs"
                              >
                                {{ item.organizationName }}
                              </span>
                            </template>
                          </FormInputCombobox>
                        </FormControl>
                        <FormDescription>
                          {{ $t('orders.quotation_owner_description') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                    <FormField
                      v-slot="{ componentField }"
                      name="details.paymentTerms"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('orders.payment_terms') }}</FormLabel>
                        <FormControl>
                          <Select v-bind="componentField">
                            <SelectTrigger>
                              <SelectValue
                                :placeholder="$t('orders.payment_terms')"
                              />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem
                                v-for="term in paymentTermsOptions"
                                :key="term"
                                :value="term"
                              >
                                {{ term }}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1+1">
                    <FormField
                      v-slot="{ componentField }"
                      name="details.ourReference"
                    >
                      <FormItem>
                        <FormLabel>{{ $t('our_reference') }}</FormLabel>
                        <FormControl>
                          <FormInputCombobox
                            v-bind="componentField"
                            :data-set="salesRepOptions"
                            entity-key="our_reference"
                            :heading="$t('orders.existing_sales_reps')"
                            :placeholder="$t('our_reference')"
                            :maxlength="QUOTATION_OUR_REFERENCE_MAX_LENGTH"
                          >
                            <template #item="{ item }">
                              <span class="truncate">{{ item.name }}</span>
                              <span
                                v-if="item.organizationName"
                                class="text-muted-foreground truncate text-xs"
                              >
                                {{ item.organizationName }}
                              </span>
                            </template>
                          </FormInputCombobox>
                        </FormControl>
                        <FormDescription>
                          {{ $t('orders.quotation_owner_description') }}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </FormField>
                  </FormGrid>
                  <FormGrid design="1">
                    <FormField
                      v-slot="{ value, handleChange }"
                      name="details.requireConfirmation"
                    >
                      <FormItemSwitch
                        :model-value="value"
                        :label="$t('orders.require_confirmation')"
                        :description="
                          $t('orders.require_confirmation_description')
                        "
                        class="mt-4"
                        @update:model-value="handleChange"
                      >
                        <template #after-label>
                          <QuotationWorkflowInfo
                            :require-confirmation="value"
                            edit-mode
                            @update:require-confirmation="handleChange"
                          />
                        </template>
                      </FormItemSwitch>
                    </FormField>
                  </FormGrid>
                </FormGridWrap>
              </ContentEditCard>

              <QuotationRequestDetails
                v-if="entityData?.request"
                :request="entityData.request"
              />
              <ContentEditCard
                v-else-if="orderDetailsEditable"
                :create-mode="false"
                :title="$t('orders.order_details')"
                :description="$t('orders.order_details_description')"
              >
                <QuotationOrderDetailsFields />
              </ContentEditCard>

              <!-- Customer -->
              <ContentEditCard :create-mode="false" :title="$t('customer')">
                <template #header-action>
                  <ContentEditCustomerPanel
                    :company="selectedCompany"
                    :available-buyers="availableBuyers"
                    :buyer-disabled-reason="
                      buyerLocked
                        ? $t('orders.revision_keeps_buyer')
                        : undefined
                    "
                    :current-buyer-id="form.values.details?.buyerId || ''"
                    :current-billing-address-id="selectedBillingAddressId"
                    :current-shipping-address-id="selectedShippingAddressId"
                    @save="handleCustomerPanelSave"
                  >
                    <Button variant="outline" size="sm">
                      {{ $t('change') }}
                    </Button>
                  </ContentEditCustomerPanel>
                </template>

                <QuotationCustomerDisplay
                  :company-name="selectedCompany?.name"
                  :vat-number="selectedCompany?.vatNumber"
                  :billing-address="billingAddress"
                  :shipping-address="shippingAddress"
                  :buyer-name="currentBuyerName"
                  :loading="fetchingData"
                />
              </ContentEditCard>
            </template>
          </ContentEditMainContent>
        </KeepAlive>

        <!-- TAB 1: PRODUCTS (draft edit mode) -->
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 1 && !createMode && !sentMode"
            :key="`tab-products`"
          >
            <ContentEditCard :create-mode="false" :title="$t('product', 2)">
              <template #header-action>
                <SelectorPanel
                  :selection="skuSelection"
                  :mode="SelectorMode.Simple"
                  entity-key="product"
                  :entities="productsWithSkus"
                  :entity-type="SelectorEntityType.Sku"
                  :options="[
                    {
                      id: 'product',
                      group: 'ids',
                      label: $t('product', 2),
                    },
                  ]"
                  @save="updateSkuSelection"
                >
                  <ButtonIcon icon="new" size="sm">
                    {{ $t('add_entity', { entityKey: 'product' }, 2) }}
                  </ButtonIcon>
                </SelectorPanel>
              </template>
              <template v-if="!loadingProducts">
                <div
                  v-if="selectedCompany?.priceLists?.length"
                  class="dark:bg-input mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5"
                >
                  <span class="text-primary text-xs font-medium">
                    {{ $t('orders.price_lists_applied') }}:
                  </span>
                  <NuxtLink
                    v-for="pl in selectedCompany.priceLists"
                    :key="pl._id"
                    :to="entityEditUrl('price_list', pl._id)"
                    target="_blank"
                    :class="
                      cn(
                        'bg-secondary dark:bg-card dark:hover:border-primary/50 data-[state=active]:ring-ring ring-offset-background hover:bg-muted/80 flex h-6 items-center rounded-md border px-2 py-0.5 text-sm transition-colors data-[state=active]:ring-2 data-[state=active]:ring-offset-2 dark:h-7',
                      )
                    "
                  >
                    {{ pl.name }}
                    <LucideExternalLink class="ml-1.5 size-3" />
                  </NuxtLink>
                </div>
                <TableView
                  :columns="selectedSkuColumns"
                  :data="quotationProductRows"
                  entity-key="product"
                  :mode="TableMode.Minimal"
                  :empty-description="
                    t(
                      'empty_description_not_added',
                      {
                        entityKey: 'product',
                      },
                      2,
                    )
                  "
                  :page-size="10"
                />
                <ContentPriceSummary
                  v-if="displayTotal && displayItems.length"
                  v-model:discount-type="discountType"
                  v-model:discount-value="discountValue"
                  v-model:shipping-fee="shippingFeeInput"
                  class="mx-3"
                  edit-mode
                  :total="displayTotal"
                  :currency="selectedCurrency || entityData?.currency || ''"
                  @blur="debouncedCallPreview()"
                />
              </template>
              <template v-else>
                <div class="flex items-center justify-center py-8">
                  <LucideLoader2
                    class="text-muted-foreground size-6 animate-spin"
                  />
                </div>
              </template>
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>

        <!-- TAB 1: COMMUNICATION (sent mode, not on a replaced version) -->
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 1 && showCommunication"
            :key="`tab-communications`"
          >
            <ContentEditCard :create-mode="false" :title="$t('communication')">
              <QuotationCommunications
                :communications="communications"
                :current-user-email="userStore.userEmail"
                :loading="messageLoading"
                :edit-loading="messageEditLoading"
                :message-send-success-count="messageSendSuccessCount"
                :revisions-by-number="messageRevisions"
                @send-message="handleSendMessage"
                @edit-message="handleEditMessage"
                @delete-message="handleDeleteMessage"
              />
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>

        <!-- CHANGELOG TAB (sent mode): 2, or 1 without Communication -->
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === changelogTab && sentMode"
            :key="`tab-changelog`"
          >
            <QuotationReplacedNotice
              v-if="replacedBy"
              :quotation-number="entityData.quotationNumber"
              :replaced-by="replacedBy"
              :request="answeredRequest"
            />
            <ContentEditCard
              :create-mode="false"
              :title="$t('changelog.tab_title')"
            >
              <ContentChangelog
                :entries="changelogEntries"
                :exclude-areas="['message']"
                :loading="changelogLoading"
                :error="changelogError"
                @retry="fetchChangelog"
              />
            </ContentEditCard>
          </ContentEditMainContent>
        </KeepAlive>

        <template #sidebar>
          <ContentEditSummary v-bind="summaryProps">
            <template v-if="externallyManaged" #before-summary>
              <Item variant="outline">
                <ItemMedia variant="icon">
                  <LucideLock class="text-muted-foreground" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>
                    {{ $t('orders.quotation_read_only_title') }}
                  </ItemTitle>
                  <ItemDescription>
                    {{
                      $t('managed_externally_in', { source: externalSystem })
                    }}
                  </ItemDescription>
                </ItemContent>
              </Item>
            </template>
            <template #after-summary>
              <ContentDataList
                v-if="!createMode && companySummary.length"
                :data-list="companySummary"
                :label="$t('customer')"
              />
              <ContentDataList
                v-if="!createMode && entityData"
                :data-list="salesSummary"
                :label="$t('sales')"
              />
              <ContentDataList
                v-if="!createMode && productsSummary.length"
                :data-list="productsSummary"
                :label="$t('product', 2)"
              />
              <Separator
                v-if="!createMode && productsSummary.length"
                class="my-5"
              />
              <ContentPriceSummary
                v-if="!createMode && displayTotal && displayItems.length"
                :total="displayTotal"
                :currency="entityData?.currency || selectedCurrency || ''"
              />
            </template>
          </ContentEditSummary>
        </template>
      </ContentEditMain>
    </form>
  </ContentEditWrap>
</template>
