<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import * as z from 'zod';
import {
  TableMode,
  type ChangelogEntry,
  type PlainDataItem,
  type SalesOrganization,
  type SalesOrganizationBase,
  type SalesOrganizationCreate,
  type SalesGrant,
  type SalesOrganizationDeleteCheck,
  type SalesOrganizationType,
  type SalesOrganizationUpdate,
  type SalesRepEntry,
  type SalesRepPerson,
  type SalesRepRow,
  type SchemaFormFieldOption,
} from '#shared/types';
import { ENTITIES, entityEditUrl } from '#shared/utils/entities';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/components/ui/toast/use-toast';
import type { ColumnDef, Table } from '@tanstack/vue-table';
import type { VNode } from 'vue';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  LucideBuilding2,
  LucideMoreHorizontal,
  LucideSquarePen,
  LucideTrash,
  LucideUserRound,
  StatusBadge,
  Tag,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '#components';

const scope = 'pages/customers/sales-organisations/[id].vue';
const { t } = useI18n();
const route = useRoute();
const { geinsLogError } = useGeinsLog(scope);
const { formatDate } = useDate();
const { toast } = useToast();
const breadcrumbsStore = useBreadcrumbsStore();
const { customerApi, changelogApi } = useGeinsRepository();

// The changelog's name for it, not the `_type` (`geins.wholesale_sales_organization`).
const CHANGELOG_ENTITY = 'salesorganization';
const TYPES: SalesOrganizationType[] = ['internal', 'external'];
const TYPE_ICONS: Record<SalesOrganizationType, string> = {
  internal: 'UsersRound',
  external: 'Handshake',
};

// FORM
const formSchema = toTypedSchema(
  z.object({
    default: z
      .object({
        name: z
          .string()
          .trim()
          .min(1, t('entity_required', { entityKey: 'name' }))
          .max(100, t('form.max_characters', { max: 100 })),
        type: z.enum(['internal', 'external']),
        linkCompany: z.boolean(),
        accountId: z.string().optional(),
        // Checked on the whole list so the message lands on the field.
        tags: z
          .array(z.string())
          .refine((v) => v.length <= 100, {
            message: t('max_count_entity', { entityKey: 'tag', max: 100 }, 2),
          })
          .refine((v) => v.every((tag) => tag.trim().length <= 64), {
            message: t('max_length_entity', { entityKey: 'tag', max: 64 }),
          }),
      })
      .refine((v) => v.type !== 'external' || !v.linkCompany || !!v.accountId, {
        message: t('entity_required', { entityKey: 'company' }),
        path: ['accountId'],
      }),
  }),
);

const entityBase: SalesOrganizationCreate = {
  name: '',
  type: 'external',
  active: true,
  accountId: '',
  tags: [],
};

// The draft compared for unsaved changes: same keys in the same order whether
// built from the response or from the form.
const toDraft = (
  source: Pick<SalesOrganizationBase, 'name' | 'type' | 'active' | 'tags'> & {
    _id?: string;
    accountId?: string;
  },
): SalesOrganizationUpdate => ({
  _id: source._id,
  name: source.name,
  type: source.type,
  active: source.active,
  accountId: source.accountId ?? '',
  tags: [...(source.tags ?? [])],
});

const formValuesFrom = (
  data: SalesOrganizationCreate | SalesOrganizationUpdate,
) => ({
  default: {
    name: data.name ?? '',
    type: data.type ?? 'external',
    linkCompany: !!data.accountId,
    accountId: data.accountId ?? '',
    tags: data.tags ?? [],
  },
});

// Display-only response data (grants, isDefault, dates).
const organization = ref<SalesOrganization>();

const tabs = [
  t('general'),
  t('sales_rep', 2),
  t('company', 2),
  t('changelog.tab_title'),
];
const salesRepsTab = 1;
const companiesTab = 2;
const changelogTab = 3;

// Saved with the page's Save, so drafts and removals count as unsaved changes
// until then. The getter runs only after setup.
const salesReps = useSalesOrganizationReps({
  salesOrganizationId: () => entityId.value,
});
const salesRepGrantOptions = useSalesRepGrantOptions();
const studioUsers = useSalesRepStudioUsers({
  salesOrganizationId: () => entityId.value,
});
// The organisation's own districts and companies, saved with the page too.
const grants = useSalesOrganizationGrants({
  salesOrganizationId: () => entityId.value,
});
const { draft: grantsDraft } = grants;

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
  confirmLeave,
  createEntity,
  updateEntity,
  deleteEntity,
  parseAndSaveData,
} = useEntityEdit<
  SalesOrganizationBase,
  SalesOrganization,
  SalesOrganizationCreate,
  SalesOrganizationUpdate
>({
  entity: ENTITIES.sales_organisation,
  repository: customerApi.salesOrganization,
  validationSchema: formSchema,
  initialEntityData: entityBase,
  initialUpdateData: toDraft(entityBase),
  externalChanges: computed(
    () => salesReps.hasChanges.value || grants.hasChanges.value,
  ),
  // With rep or grant changes, handleSave toasts once those are saved too.
  updateToast: () => !salesReps.hasChanges.value && !grants.hasChanges.value,
  getInitialFormValues: (data) => formValuesFrom(data),
  reshapeEntityData: (entity) => toDraft(entity),
  parseEntityData: (entity) => {
    organization.value = entity;
    grants.sync(entity);
    entityLiveStatus.value = entity.active;
    breadcrumbsStore.setCurrentTitle(entityPageTitle.value);
    form.setValues(formValuesFrom(entity));
  },
  prepareCreateData: (formData): SalesOrganizationCreate => {
    const values = formData.default;
    const accountId = salesOrganizationAccountId(values);
    return {
      name: values.name.trim(),
      type: values.type,
      active: entityDataCreate.value.active,
      tags: [],
      ...(accountId && { accountId }),
    };
  },
  // From the form values, not the draft: the draft follows the form only after
  // a debounce, so a quick Save would send stale values. Active is draft-only.
  prepareUpdateData: (formData, draft) =>
    salesOrganizationUpdateBody(formData.default, {
      active: draft?.active ?? true,
      savedAccountId: organization.value?.accountId ?? '',
    }),
  onFormValuesChange: (values): void => {
    const v = values.default ?? {};
    const accountId = salesOrganizationAccountId(v);
    if (createMode.value) {
      entityDataCreate.value = {
        name: v.name ?? '',
        type: v.type ?? entityDataCreate.value.type,
        active: entityDataCreate.value.active,
        accountId,
        tags: [],
      };
      return;
    }
    entityDataUpdate.value = toDraft({
      _id: entityDataUpdate.value._id,
      name: v.name ?? '',
      type: v.type ?? entityDataUpdate.value.type ?? 'external',
      active: entityDataUpdate.value.active ?? true,
      accountId,
      tags: v.tags ?? [],
    });
  },
});

const { handleFetchResult } = usePageError({
  entity: ENTITIES.sales_organisation,
  entityId: entityId.value,
  scope,
});

const isDefault = computed(() => !!organization.value?.isDefault);
// Saved and on screen alike: the invite route refuses a rep of an inactive one.
const organizationActive = computed(
  () =>
    organization.value?.active !== false &&
    entityDataUpdate.value.active !== false,
);
// The form's type, not the draft's: the draft follows only after a debounce.
const currentType = computed<SalesOrganizationType | undefined>(
  () => form.values.default?.type ?? entityData.value?.type,
);
const isExternal = computed(() => currentType.value === 'external');

const typeOptions = computed<SchemaFormFieldOption[]>(() =>
  TYPES.map((type) => ({
    value: type,
    label: t(`sales_organisations.type_${type}`),
    description: t(`sales_organisations.type_${type}_description`),
    icon: TYPE_ICONS[type],
  })),
);

// LINKED COMPANY
// A company links to one organisation at most, so the picker leaves out the
// ones linked elsewhere.
const companyNames = ref(new Map<string, string>());
const companyOptions = ref<PlainDataItem[]>([]);
const fetchCompanies = async () => {
  try {
    const companies = await customerApi.company.list();
    const list = Array.isArray(companies) ? companies : [];
    companyNames.value = new Map(list.map((c) => [c._id, c.name]));
    companyOptions.value = list
      .filter(
        (c) =>
          !c.salesOrganizationId || c.salesOrganizationId === entityId.value,
      )
      .map((c) => ({ label: c.name, value: c._id }));
  } catch (err) {
    geinsLogError('failed to fetch companies:', err);
  }
};

// District names for the summary tooltip and the grants.
const districtNames = ref(new Map<string, string>());
const grantDistricts = computed(() =>
  [...districtNames.value].map(([_id, name]) => ({ _id, name })),
);
const fetchDistricts = async () => {
  try {
    const districts = await customerApi.salesDistrict.list();
    const list = Array.isArray(districts) ? districts : [];
    districtNames.value = new Map(list.map((d) => [d._id, d.name]));
  } catch (err) {
    geinsLogError('failed to fetch districts:', err);
  }
};

// TAGS
const tagOptions = ref<EntityBaseWithName[]>([]);
const fetchTags = async () => {
  try {
    const tags = await customerApi.salesOrganization.tags();
    tagOptions.value = (Array.isArray(tags) ? tags : []).map((tag) => ({
      _id: tag,
      _type: 'tag',
      name: tag,
    }));
  } catch (err) {
    geinsLogError('failed to fetch tags:', err);
  }
};

// COUNTS (summary + delete check)
const salesRepCount = ref<number | null>(null);
const reachCount = ref<number | null>(null);
const internalCount = ref<number | null>(null);
// Delete waits for these so it opens the right dialog first time.
const countsLoaded = ref(false);
const fetchCounts = async () => {
  const api = customerApi.salesOrganization;
  const [reps, reach, internal] = await Promise.allSettled([
    api.id(entityId.value).salesRepCount(),
    api.id(entityId.value).accounts({ pageSize: 1 }),
    api.query({ types: ['internal'], pageSize: 1 }),
  ]);
  salesRepCount.value = reps.status === 'fulfilled' ? reps.value : null;
  reachCount.value =
    reach.status === 'fulfilled' ? reach.value.totalCount : null;
  internalCount.value =
    internal.status === 'fulfilled' ? internal.value.totalCount : null;
  countsLoaded.value = true;
};

// "Covers" follows the saved grants, so every save reads it again.
const reachFetchKey = computed(
  () => `sales-organisation-${entityId.value}-reach`,
);
const savedGrantCount = computed(
  () =>
    (organization.value?.districts?.length ?? 0) +
    (organization.value?.accounts?.length ?? 0),
);
const refreshReach = () =>
  Promise.all([fetchCounts(), refreshNuxtData(reachFetchKey.value)]);

// ACTIONS
// Giving the internal team something reaches every rep in it, so Save asks
// first when something was added.
const internalGrantDialogOpen = ref(false);
const addedGrantNames = computed(() => [
  ...grants.added.value.districtIds.map(
    (id) => districtNames.value.get(id) ?? id,
  ),
  ...grants.added.value.accountIds.map(
    (id) => companyNames.value.get(id) ?? id,
  ),
]);
const activeSalesRepCount = computed(
  () => salesReps.visibleEntries.value.filter((e) => e.draft.active).length,
);

// A changed rep that can't be saved stops it all and opens, showing why.
const handleSave = async () => {
  const { valid } = await form.validate();
  if (!valid) return;
  const invalidRep = salesReps.entries.value.find(
    (entry) =>
      !entry.markedForDeletion &&
      isSalesRepEntryDirty(entry) &&
      salesRepDraftIssues(entry.draft, { isNew: !entry.saved }).length > 0,
  );
  if (invalidRep) {
    currentTab.value = salesRepsTab;
    openSalesRep(invalidRep.key);
    await nextTick();
    await salesRepEditors.get(invalidRep.key)?.validate();
    return;
  }
  if (currentType.value === 'internal' && addedGrantNames.value.length) {
    internalGrantDialogOpen.value = true;
    return;
  }
  await saveAll();
};
const confirmInternalGrant = async () => {
  internalGrantDialogOpen.value = false;
  await saveAll();
};

// The organisation first, then its grants (only the lists that changed), then
// its reps. A grant or rep call that fails keeps its change, so Save stays
// enabled for a retry.
const saveAll = async () => {
  const grantChanges = grants.hasChanges.value;
  const repChanges = salesReps.hasChanges.value;
  try {
    await updateEntity();
  } catch (err) {
    geinsLogError('failed to save sales organisation:', err);
    return;
  }
  if (!grantChanges && !repChanges) {
    await refreshReach();
    return;
  }
  const draftKeys = new Set(
    salesReps.entries.value.filter((e) => !e.saved).map((e) => e.key),
  );
  loading.value = true;
  try {
    if (grantChanges) {
      await grants.save();
      await reloadOrganization();
    }
    if (repChanges) await salesReps.save();
  } finally {
    loading.value = false;
  }
  // The organisation saved, so the toast is positive whatever the grants and
  // reps did: a failed call has its own error toast.
  const toInvite = salesRepsToInvite(salesReps.entries.value, draftKeys);
  toast({
    title: t('entity_updated', { entityKey }),
    variant: 'positive',
    ...(toInvite.length > 0 && {
      description: t(
        'sales_organisations.invite_needed',
        { count: toInvite.length },
        toInvite.length,
      ),
      action: () =>
        h(
          ToastAction,
          {
            altText: t('sales_organisations.invite_show_them'),
            onClick: showSalesReps,
          },
          () => t('sales_organisations.invite_show_them'),
        ),
    }),
  });
  await Promise.all([repChanges && salesReps.load(), refreshReach()]);
};

// The grant routes answer without the organisation, so its grants are read
// again for the summary and the reps table.
const reloadOrganization = async () => {
  try {
    await parseAndSaveData(
      await customerApi.salesOrganization.get(entityId.value),
    );
  } catch (err) {
    geinsLogError('failed to reload sales organisation:', err);
  }
};

const handleCreate = async () => {
  const { valid } = await form.validate();
  if (!valid) return;
  try {
    await createEntity();
  } catch (err) {
    geinsLogError('failed to create sales organisation:', err);
  }
};

// ACTIVE + DEACTIVATE
// Turning Active off asks first; the draft changes and Save stores it.
const deactivateDialogOpen = ref(false);
const onActiveChange = (value?: boolean) => {
  if (createMode.value) {
    entityDataCreate.value = { ...entityDataCreate.value, active: !!value };
    return;
  }
  if (value) {
    entityDataUpdate.value = { ...entityDataUpdate.value, active: true };
    return;
  }
  deactivateDialogOpen.value = true;
};
const confirmDeactivate = () => {
  entityDataUpdate.value = { ...entityDataUpdate.value, active: false };
  deactivateDialogOpen.value = false;
};

// DELETE
const { deleteDialogOpen, deleting, openDeleteDialog, confirmDelete } =
  useDeleteDialog(deleteEntity, entityListUrl);
const deleteCheck = computed<SalesOrganizationDeleteCheck>(() =>
  salesOrganizationDeleteCheck(
    {
      type: organization.value?.type ?? 'external',
      active: entityDataUpdate.value.active ?? true,
    },
    {
      salesRepCount: salesRepCount.value ?? 0,
      // Unknown counts as more than one: no warning beats a wrong one.
      internalCount: internalCount.value ?? 2,
    },
  ),
);
const deactivateInstead = () => {
  deleteDialogOpen.value = false;
  deactivateDialogOpen.value = true;
};

// SALES REPS
const salesRepName = (entry: SalesRepEntry) =>
  salesRepDraftName(entry, studioUsers.nameOf(entry.draft.apiUsername)) ||
  entry.draft.email.trim() ||
  t('new_entity', { entityKey: 'sales_rep' });

// The organisation's districts first, then the rep's own (as edited, not yet
// saved): a rep can act for every company in both.
const salesRepRows = computed<SalesRepRow[]>(() => {
  const organizationIds = (organization.value?.districts ?? []).map(
    (district) => district._id,
  );
  const districtName = (id: string) => districtNames.value.get(id) ?? id;
  return salesReps.visibleEntries.value.map((entry) => ({
    key: entry.key,
    name: salesRepName(entry),
    email: salesRepEmail(entry.draft, studioUsers.users.value),
    districts: [
      ...organizationIds.map((districtId) => ({
        districtId,
        name: districtName(districtId),
        fromOrganization: true,
      })),
      ...entry.draft.districtIds
        .filter((districtId) => !organizationIds.includes(districtId))
        .map((districtId) => ({
          districtId,
          name: districtName(districtId),
          fromOrganization: false,
        })),
    ],
    active: entry.draft.active,
    draft: !entry.saved,
    studio: !!entry.draft.apiUsername,
    storefront: entry.draft.storefront,
  }));
});

// The Studio users' emails fill in when they arrive; the table doesn't wait.
watch(currentTab, (tab) => {
  if (tab === salesRepsTab) studioUsers.loadUsers();
});

const { getBasicHeaderStyle, getBasicCellStyle } = useColumns<SalesRepRow>();
const salesRepHeader =
  (title: string) =>
  ({ table }: { table: Table<SalesRepRow> }) =>
    h('div', { class: cn(getBasicHeaderStyle(table), 'px-3 sm:px-3') }, title);
const fixedSalesRepColumnSize = (size: number) => ({
  size,
  minSize: size,
  maxSize: size,
});
const withTooltip = (trigger: VNode, content: string) =>
  h(TooltipProvider, { delayDuration: 100 }, () =>
    h(Tooltip, null, () => [
      h(TooltipTrigger, { asChild: true }, () => trigger),
      h(TooltipContent, null, () => content),
    ]),
  );

const noValue = () => h('span', { class: 'text-muted-foreground' }, '–');

const salesRepColumns = computed<ColumnDef<SalesRepRow>[]>(() => [
  {
    id: 'name',
    ...fixedSalesRepColumnSize(0),
    header: salesRepHeader(t('name')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        h(
          'button',
          {
            type: 'button',
            class:
              'max-w-full min-w-0 truncate text-left font-medium hover:underline',
            onClick: () => openSalesRep(row.original.key),
          },
          row.original.name,
        ),
      ),
  },
  {
    id: 'email',
    ...fixedSalesRepColumnSize(220),
    header: salesRepHeader(t('email')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        row.original.email
          ? h('span', { class: 'truncate' }, row.original.email)
          : noValue(),
      ),
  },
  {
    id: 'districts',
    ...fixedSalesRepColumnSize(200),
    header: salesRepHeader(t('district', 2)),
    cell: ({ table, row }) =>
      h(
        'div',
        {
          // Wraps, so a rep's own districts aren't cut off behind the organisation's.
          class: cn(
            getBasicCellStyle(table),
            'h-auto min-h-8 flex-wrap gap-1 overflow-visible py-1.5 whitespace-normal sm:h-auto sm:min-h-10',
          ),
        },
        row.original.districts.length
          ? row.original.districts.map((district) => {
              const tag = h(
                Tag,
                {
                  key: district.districtId,
                  size: 'sm',
                  // Focusable only where it has a tooltip.
                  ...(district.fromOrganization && { tabindex: 0 }),
                },
                () => [
                  district.fromOrganization &&
                    h(LucideBuilding2, {
                      class: 'text-muted-foreground size-3',
                    }),
                  district.name,
                ],
              );
              return district.fromOrganization
                ? withTooltip(
                    tag,
                    t('sales_organisations.district_from_organisation'),
                  )
                : tag;
            })
          : noValue(),
      ),
  },
  {
    id: 'worksIn',
    ...fixedSalesRepColumnSize(160),
    header: salesRepHeader(t('sales_organisations.rep_works_in')),
    cell: ({ table, row }) => {
      const places = [
        row.original.studio && t('sales_organisations.rep_studio'),
        row.original.storefront && t('sales_organisations.rep_storefront'),
      ].filter((place) => place !== false);
      return h(
        'div',
        { class: cn(getBasicCellStyle(table), 'gap-1') },
        places.length
          ? places.map((label) => h(Tag, { key: label, size: 'sm', label }))
          : noValue(),
      );
    },
  },
  {
    id: 'status',
    ...fixedSalesRepColumnSize(110),
    header: salesRepHeader(t('status')),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: getBasicCellStyle(table) },
        row.original.draft
          ? withTooltip(
              h(
                'span',
                { tabindex: 0, class: 'inline-flex' },
                h(StatusBadge, { status: 'draft', label: t('draft') }),
              ),
              t('sales_organisations.rep_draft_tooltip'),
            )
          : h(StatusBadge, { status: row.original.active }),
      ),
  },
  {
    id: 'actions',
    ...fixedSalesRepColumnSize(49),
    enableHiding: false,
    enableSorting: false,
    header: ({ table }) => h('div', { class: getBasicHeaderStyle(table) }),
    cell: ({ table, row }) =>
      h(
        'div',
        { class: cn(getBasicCellStyle(table), 'justify-center px-2.5') },
        h(DropdownMenu, null, () => [
          h(DropdownMenuTrigger, { asChild: true }, () =>
            h(
              Button,
              {
                class: 'size-6 p-1 sm:size-7',
                size: 'xs',
                variant: 'outline',
                'aria-label': t('actions'),
              },
              () => h(LucideMoreHorizontal, { class: 'size-3.5' }),
            ),
          ),
          h(DropdownMenuContent, { align: 'end' }, () => [
            h(
              DropdownMenuItem,
              { onClick: () => openSalesRep(row.original.key) },
              () => [
                h(LucideSquarePen, { class: 'mr-2 size-4' }),
                h('span', t('edit')),
              ],
            ),
            h(DropdownMenuSeparator),
            h(
              DropdownMenuItem,
              { onClick: () => removeSalesRep(row.original) },
              () => [
                h(LucideTrash, { class: 'mr-2 size-4' }),
                h('span', t('remove_entity', { entityKey: 'sales_rep' })),
              ],
            ),
          ]),
        ]),
      ),
  },
]);

const salesRepsDescription = computed(() =>
  organization.value?.type === 'internal'
    ? t('sales_organisations.sales_reps_description_internal')
    : t('sales_organisations.sales_reps_description_external', {
        name: organization.value?.name ?? '',
      }),
);
const salesRepsEmptyDescription = computed(() =>
  organization.value?.type === 'internal'
    ? t('sales_organisations.sales_reps_empty_internal')
    : t('sales_organisations.sales_reps_empty_external'),
);

// A new rep starts with the login it usually has: a partner's rep the
// storefront, an internal rep a Studio user.
const addNewSalesRep = () => {
  const external = organization.value?.type !== 'internal';
  openSalesRep(salesReps.addDraft(external ? { storefront: true } : {}));
};

// Add asks which way in: a new person, someone at the linked company (partners
// only) or a Studio user. The form's link, not the saved one: Save stores the
// link before it creates the reps (the API refuses another company's people).
const linkedCompanyId = computed(() =>
  isExternal.value ? (entityData.value?.accountId ?? '') : '',
);
const takenSalesRepEmails = computed(() =>
  salesRepTakenEmails(salesReps.entries.value),
);
const addSalesRepDialogOpen = ref(false);
const addSalesRep = () => {
  addSalesRepDialogOpen.value = true;
};
const studioUserPicks = computed(() =>
  studioUsers.picksFor(salesReps.entries.value),
);
const confirmAddNewSalesRep = () => {
  addSalesRepDialogOpen.value = false;
  addNewSalesRep();
};
// They stay drafts on the list until Save, like any new rep.
const addSalesRepsFromCompany = (people: SalesRepPerson[]) => {
  for (const person of people) {
    salesReps.addDraft(salesRepDraftFromPerson(person), {
      personEmail: person.email,
    });
  }
  addSalesRepDialogOpen.value = false;
};
const addSalesRepsFromStudio = (apiUsernames: string[]) => {
  for (const apiUsername of apiUsernames) {
    salesReps.addDraft(salesRepDraftFromStudioUser(apiUsername));
  }
  addSalesRepDialogOpen.value = false;
};

// The rep page replaces the table. Opened pages stay mounted (hidden behind
// the table or another rep), so their form state survives going back. Keyed
// by the entry key, which a draft keeps once Save creates it.
const openedSalesRepKeys = ref<string[]>([]);
const activeSalesRepKey = ref<string>();
const openedSalesReps = computed(() =>
  salesReps.visibleEntries.value.filter((entry) =>
    openedSalesRepKeys.value.includes(entry.key),
  ),
);
const openSalesRep = (key: string) => {
  if (!openedSalesRepKeys.value.includes(key)) {
    openedSalesRepKeys.value.push(key);
  }
  activeSalesRepKey.value = key;
  studioUsers.load();
};
// Backing out of a new rep nobody filled in drops it again.
const leaveSalesRep = () => {
  const entry = salesReps.entries.value.find(
    (e) => e.key === activeSalesRepKey.value,
  );
  if (entry && !entry.saved && isEmptySalesRepDraft(entry.draft)) {
    salesReps.removeDraft(entry.key);
  }
  activeSalesRepKey.value = undefined;
};
// A rep that's gone (removed, or deleted elsewhere) drops its page.
watch(salesReps.visibleEntries, (entries) => {
  const keys = entries.map((entry) => entry.key);
  openedSalesRepKeys.value = openedSalesRepKeys.value.filter((key) =>
    keys.includes(key),
  );
  if (!keys.includes(activeSalesRepKey.value ?? '')) {
    activeSalesRepKey.value = undefined;
  }
});
// The after-Save toast's "Show them": the list, since there's no invite state to filter on.
const showSalesReps = () => {
  if (activeSalesRepKey.value) leaveSalesRep();
  currentTab.value = salesRepsTab;
};
// Leaving the tab closes the rep page, so coming back lands on the list.
watch(currentTab, (tab) => {
  if (tab !== salesRepsTab && activeSalesRepKey.value) leaveSalesRep();
});

interface SalesRepEditorHandle {
  validate: () => Promise<boolean>;
}
const isSalesRepEditor = (el: unknown): el is SalesRepEditorHandle =>
  typeof el === 'object' && el !== null && 'validate' in el;
const salesRepEditors = new Map<string, SalesRepEditorHandle>();
const setSalesRepEditor = (key: string) => (el: unknown) => {
  if (isSalesRepEditor(el)) salesRepEditors.set(key, el);
  else salesRepEditors.delete(key);
};

// A draft goes at once. A saved rep asks first and is hidden until Save
// deletes it, so leaving without saving brings it back.
const removingSalesRep = ref<SalesRepRow>();
const removeSalesRepDialogOpen = ref(false);
const removeSalesRep = (row: SalesRepRow) => {
  if (row.draft) return salesReps.removeDraft(row.key);
  removingSalesRep.value = row;
  removeSalesRepDialogOpen.value = true;
};
const confirmRemoveSalesRep = () => {
  if (removingSalesRep.value) {
    salesReps.markForDeletion(removingSalesRep.value.key);
  }
  removeSalesRepDialogOpen.value = false;
};

// COMPANIES
// Every company, for the grants' quick add and Browse: read on the tab's
// first visit, since it's every page of the company query.
const grantCompanies = useCompanyOptions();
watch(currentTab, (tab) => {
  if (
    tab === companiesTab &&
    !grantCompanies.options.value.length &&
    !grantCompanies.loading.value
  ) {
    grantCompanies.load();
  }
});

// CHANGELOG
const changelogEntries = ref<ChangelogEntry[]>([]);
const changelogLoading = ref(false);
const changelogError = ref(false);
const fetchChangelog = async () => {
  if (createMode.value) return;
  changelogLoading.value = true;
  changelogError.value = false;
  try {
    changelogEntries.value = await changelogApi.getForEntity(
      CHANGELOG_ENTITY,
      entityId.value,
    );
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
const countOrNone = (count: number | null | undefined) =>
  count === null || count === undefined ? '–' : count || t('none');

// The count, with the names in a tooltip (an unknown id shows as itself).
const grantItem = (
  label: string,
  grants: SalesGrant[] | undefined,
  names: Map<string, string>,
  entityKey: string,
): DataItem => {
  if (!grants) return { label, value: '–' };
  if (!grants.length) return { label, value: t('none') };
  const list = grants.map((grant) => names.get(grant._id) ?? grant._id);
  return {
    label,
    value: list,
    displayValue: list.join(', '),
    displayType: DataItemDisplayType.Array,
    entityKey,
  };
};

// The saved reps' names on hover; the count alone while they load or failed.
const salesRepItem = (): DataItem => {
  const label = t('sales_rep', 2);
  const count = { label, value: countOrNone(salesRepCount.value) };
  if (salesReps.error.value) return count;
  const names = salesReps.entries.value.flatMap((entry) =>
    entry.saved ? [entry.saved.displayName || entry.saved._id] : [],
  );
  // Names already shown stay through a reload after Save.
  if (!names.length) {
    return salesReps.loading.value || salesRepCount.value === null
      ? count
      : { label, value: t('none') };
  }
  return {
    label,
    value: names,
    displayValue: names.join(', '),
    displayType: DataItemDisplayType.Array,
    entityKey: 'sales_rep',
  };
};

const summary = computed<DataItem[]>(() => {
  const data = entityData.value;
  const list: DataItem[] = [];

  if (createMode.value) {
    if (data?.name) {
      list.push({ label: t('entity_name', { entityKey }), value: data.name });
    }
  } else {
    list.push({
      label: t('entity_id', { entityKey }),
      value: entityId.value ?? '',
      displayType: DataItemDisplayType.Copy,
    });
  }

  if (currentType.value) {
    const type = currentType.value;
    // After create the body has no type field, so the tooltip says why.
    const locked = isDefault.value
      ? t('sales_organisations.type_locked_default')
      : t('sales_organisations.type_locked');
    list.push({
      label: t('type'),
      value: t(`sales_organisations.type_${type}`),
      displayType: DataItemDisplayType.Badge,
      variant: SALES_ORGANIZATION_TYPE_VARIANTS[type],
      tooltip: [
        t(`sales_organisations.type_${type}_description`),
        ...(createMode.value ? [] : [locked]),
      ].join(' '),
    });
  }

  if (!createMode.value) {
    if (isDefault.value) {
      list.push({
        label: t('sales_organisations.default_team'),
        value: t('yes'),
      });
    }
    list.push(
      salesRepItem(),
      grantItem(
        t('district', 2),
        organization.value?.districts,
        districtNames.value,
        'district',
      ),
      grantItem(
        t('company', 2),
        organization.value?.accounts,
        companyNames.value,
        'company',
      ),
    );
    if (reachCount.value !== null) {
      list.push({
        label: t('sales_organisations.reaches'),
        value: t(
          'nr_of_entity',
          { entityKey: 'company', count: reachCount.value },
          reachCount.value,
        ),
      });
    }
  }

  if (isExternal.value) {
    const accountId = data?.accountId;
    list.push(
      accountId
        ? {
            label: t('sales_organisations.linked_company'),
            value: companyNames.value.get(accountId) ?? accountId,
            displayType: DataItemDisplayType.Link,
            href: entityEditUrl('company', accountId),
          }
        : { label: t('sales_organisations.linked_company'), value: t('none') },
    );
  }

  if (!createMode.value) {
    const tags = data?.tags ?? [];
    list.push({
      label: t('tag', 2),
      value: tags.length ? tags.join(', ') : t('none'),
    });
    if (organization.value?.createdAt) {
      list.push({
        label: t('created'),
        value: formatDate(organization.value.createdAt),
      });
    }
  }

  return list;
});

const { summaryProps } = useEntityEditSummary({
  createMode,
  formTouched,
  summary,
  settingsSummary: computed<DataItem[]>(() => []),
  entityKey,
  entityLiveStatus,
});

onMounted(() => {
  fetchCompanies();
  if (!createMode.value) {
    fetchTags();
    fetchDistricts();
  }
});

// CREATE FROM A COMPANY
// "New sales organisation for this company" opens create with `?company=`. The
// form is seeded before it renders. A company that's missing or already is an
// organisation starts a plain one, not a 404.
const cancelUrl = ref(entityListUrl);
const fromCompanyId =
  createMode.value && typeof route.query.company === 'string'
    ? route.query.company
    : '';
if (fromCompanyId) {
  const { data: fromCompany } = await useAsyncData(
    `${entityKey}-new-company-${fromCompanyId}`,
    () => customerApi.company.get(fromCompanyId),
  );
  const seed = salesOrganizationFromCompany(fromCompany.value);
  if (seed) {
    entityDataCreate.value = { ...entityDataCreate.value, ...seed };
    form.setValues(formValuesFrom(entityDataCreate.value));
    cancelUrl.value = entityEditUrl('company', fromCompanyId);
  }
}

// EDIT MODE LOADING
if (!createMode.value) {
  const { data, error, refresh } = await useAsyncData<SalesOrganization>(
    entityFetchKey.value,
    () => customerApi.salesOrganization.get(entityId.value),
  );
  refreshEntityData.value = refresh;

  onMounted(async () => {
    const entity = handleFetchResult<SalesOrganization>(
      error.value,
      data.value,
    );
    await parseAndSaveData(entity);
    await Promise.all([fetchCounts(), salesReps.load()]);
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
  <SalesOrganizationDialogDelete
    v-model:open="deleteDialogOpen"
    :name="organization?.name ?? ''"
    :check="deleteCheck"
    :sales-rep-count="salesRepCount ?? 0"
    :loading="deleting"
    @confirm="confirmDelete"
    @deactivate="deactivateInstead"
  />
  <SalesOrganizationRepDialogRemove
    v-model:open="removeSalesRepDialogOpen"
    :name="removingSalesRep?.name ?? ''"
    :storefront="removingSalesRep?.storefront ?? true"
    @confirm="confirmRemoveSalesRep"
  />
  <SalesOrganizationRepDialogAdd
    v-model:open="addSalesRepDialogOpen"
    :organization-name="organization?.name ?? ''"
    :company-id="linkedCompanyId"
    :company-name="companyNames.get(linkedCompanyId) ?? linkedCompanyId"
    :taken-emails="takenSalesRepEmails"
    :studio-users="studioUserPicks"
    :studio-users-loading="studioUsers.loading.value"
    :studio-users-error="studioUsers.error.value"
    @add-new="confirmAddNewSalesRep"
    @add-people="addSalesRepsFromCompany"
    @add-studio-users="addSalesRepsFromStudio"
    @load-studio-users="studioUsers.load()"
  />
  <SalesOrganizationDialogDeactivate
    v-model:open="deactivateDialogOpen"
    :name="organization?.name ?? ''"
    :is-default="isDefault"
    @confirm="confirmDeactivate"
  />
  <SalesOrganizationDialogInternalGrant
    v-model:open="internalGrantDialogOpen"
    :name="organization?.name ?? ''"
    :added="addedGrantNames"
    :sales-rep-count="activeSalesRepCount"
    @confirm="confirmInternalGrant"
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
                :disabled="!countsLoaded"
                @click="openDeleteDialog"
              >
                <LucideLoader2
                  v-if="!countsLoaded"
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

    <form @submit.prevent>
      <ContentEditMain :show-sidebar="showSidebar">
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === 0"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              :title="
                createMode ? $t('entity_details', { entityKey }) : $t(entityKey)
              "
              :description="
                createMode ? $t('sales_organisations.create_description') : ''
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
                        <Input v-bind="componentField" type="text" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid v-if="createMode" design="1">
                  <FormField
                    v-slot="{ componentField }"
                    name="default.type"
                    keep-value
                  >
                    <FormItem>
                      <FormLabel>{{ $t('type') }}</FormLabel>
                      <FormControl>
                        <FormInputRadioCards
                          :options="typeOptions"
                          :model-value="componentField.modelValue"
                          @update:model-value="
                            componentField['onUpdate:modelValue']
                          "
                        />
                      </FormControl>
                      <FormDescription>
                        {{ $t('form.cannot_be_changed') }}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
                <FormGrid v-if="isExternal" design="1">
                  <FormField
                    v-slot="{ value, handleChange }"
                    name="default.linkCompany"
                    keep-value
                  >
                    <ContentSwitch
                      :label="$t('sales_organisations.link_company_label')"
                      :description="
                        $t('sales_organisations.link_company_description')
                      "
                      :checked="value"
                      @update:checked="handleChange"
                    >
                      <FormField
                        v-slot="{ componentField }"
                        name="default.accountId"
                        keep-value
                      >
                        <FormItem>
                          <FormLabel>{{ $t('company') }}</FormLabel>
                          <FormControl>
                            <FormInputSelectSearch
                              :data-set="companyOptions"
                              entity-key="company"
                              :model-value="componentField.modelValue"
                              @update:model-value="
                                componentField['onUpdate:modelValue']
                              "
                            />
                          </FormControl>
                          <FormDescription v-if="componentField.modelValue">
                            {{
                              $t(
                                'sales_organisations.linked_company_description',
                              )
                            }}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      </FormField>
                    </ContentSwitch>
                  </FormField>
                </FormGrid>
                <FormGrid v-if="!createMode" design="1">
                  <FormField v-slot="{ componentField }" name="default.tags">
                    <FormItem>
                      <FormLabel :optional="true">{{ $t('tag', 2) }}</FormLabel>
                      <FormControl>
                        <FormInputTagsSearch
                          :model-value="componentField.modelValue"
                          entity-key="tag"
                          :data-set="tagOptions"
                          :allow-custom-tags="true"
                          @update:model-value="
                            componentField['onUpdate:modelValue']
                          "
                        />
                      </FormControl>
                      <FormDescription>
                        {{ $t('sales_organisations.tags_description') }}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  </FormField>
                </FormGrid>
              </FormGridWrap>
            </ContentEditCard>
            <div v-if="createMode" class="flex flex-row justify-end gap-4">
              <Button variant="secondary" as-child>
                <NuxtLink :to="cancelUrl">
                  {{ $t('cancel') }}
                </NuxtLink>
              </Button>
              <Button
                :loading="loading"
                :disabled="!formValid || loading"
                @click="handleCreate"
              >
                {{ $t('create_entity', { entityKey }) }}
              </Button>
            </div>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === salesRepsTab && !createMode"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              v-show="!activeSalesRepKey"
              :create-mode="false"
              :title="$t('sales_rep', 2)"
              :description="salesRepsDescription"
            >
              <template v-if="salesRepRows.length" #header-action>
                <ButtonIcon icon="new" variant="secondary" @click="addSalesRep">
                  {{ $t('add_entity', { entityKey: 'sales_rep' }) }}
                </ButtonIcon>
              </template>
              <TableView
                :mode="TableMode.Simple"
                entity-key="sales_rep"
                id-column="key"
                :columns="salesRepColumns"
                :data="salesRepRows"
                :loading="salesReps.loading.value"
                :error="salesReps.error.value"
                :on-retry="salesReps.load"
                :empty-icon="LucideUserRound"
                :empty-description="salesRepsEmptyDescription"
                :pinned-state="null"
              >
                <template #empty-actions>
                  <ButtonIcon icon="new" @click="addSalesRep">
                    {{ $t('add_entity', { entityKey: 'sales_rep' }) }}
                  </ButtonIcon>
                </template>
              </TableView>
            </ContentEditCard>
            <div
              v-for="entry in openedSalesReps"
              v-show="activeSalesRepKey === entry.key"
              :key="entry.key"
              class="flex flex-col gap-4"
            >
              <ButtonIcon
                icon="ArrowLeft"
                variant="link"
                class="self-start no-underline"
                @click="leaveSalesRep"
              >
                {{ $t('sales_organisations.back_to_sales_reps') }}
              </ButtonIcon>
              <SalesOrganizationRepEdit
                :ref="setSalesRepEditor(entry.key)"
                v-model:draft="entry.draft"
                :saved="entry.saved"
                :organization="organization"
                :studio-user-options="
                  studioUsers.optionsFor(entry, salesReps.entries.value)
                "
                :studio-user-name="studioUsers.nameOf(entry.draft.apiUsername)"
                :studio-by-default="organization?.type === 'internal'"
                :organization-active="organizationActive"
                :unsaved-changes="hasUnsavedChanges"
                :grant-options="salesRepGrantOptions"
              />
            </div>
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === companiesTab && !createMode"
            :key="`tab-${currentTab}`"
          >
            <SalesOrganizationGrants
              v-model:grants="grantsDraft"
              :organization-name="organization?.name ?? ''"
              :districts="grantDistricts"
              :companies="grantCompanies.options.value"
              :companies-loading="grantCompanies.loading.value"
              :companies-error="grantCompanies.error.value"
              :company-names="companyNames"
              @retry="grantCompanies.load()"
            />
            <SalesOrganizationReach
              :organization-id="entityId"
              :organization-name="organization?.name ?? ''"
              :active="organization?.active !== false"
              :grant-count="savedGrantCount"
              :unsaved-grants="grants.hasChanges.value"
              :fetch-key="reachFetchKey"
            />
          </ContentEditMainContent>
        </KeepAlive>
        <KeepAlive>
          <ContentEditMainContent
            v-if="currentTab === changelogTab && !createMode"
            :key="`tab-${currentTab}`"
          >
            <ContentEditCard
              :create-mode="false"
              :title="$t('changelog.tab_title')"
              :description="$t('sales_organisations.changelog_description')"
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
          <ContentEditSummary
            v-bind="summaryProps"
            :active="entityData.active"
            @update:active="onActiveChange"
          />
        </template>
      </ContentEditMain>
    </form>
  </ContentEditWrap>
</template>
