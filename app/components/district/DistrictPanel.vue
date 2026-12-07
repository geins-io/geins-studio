<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import * as z from 'zod';
import type { SalesDistrictHolders, SalesDistrictSummary } from '#shared/types';
import { ENTITIES } from '#shared/utils/entities';
import { formatSalesSource } from '#shared/utils/sales-district';
import { useToast } from '@/components/ui/toast/use-toast';

/**
 * Add, rename and delete a district. In edit mode it also lists, read-only,
 * the companies placed in it and who holds it (organisations and reps) —
 * each is changed on the company, organisation or rep, not here. A read-only
 * district (maintained by e.g. Monitor) opens with everything disabled.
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
const { customerApi } = useGeinsRepository();
const { fetchHolders } = useSalesDistricts();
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
const { isDirty, captureBaseline } = usePanelDirty(() => form.values);

const saving = ref(false);
const holders = ref<SalesDistrictHolders>();
const holdersLoading = ref(false);
const holdersError = ref(false);

// Drops answers to a district the panel has since moved on from.
let holdersRequestId = 0;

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
    holders.value = undefined;
    if (props.district) loadHolders(props.district._id);
  },
  { immediate: true },
);

const panelTitle = computed(() =>
  isNew.value ? t('new_entity', { entityKey }) : (props.district?.name ?? ''),
);
const saveLabel = computed(() =>
  isNew.value ? t('add_entity', { entityKey }) : t('save'),
);

async function handleSave() {
  // Enter in the name field submits too, past the disabled Save button.
  if (readOnly.value || (!isNew.value && !isDirty.value)) return;
  const { valid, values } = await form.validate();
  if (!valid || !values?.name) return;
  saving.value = true;
  try {
    if (props.district) {
      await customerApi.salesDistrict.update(props.district._id, {
        name: values.name,
      });
      toast({ title: t('entity_updated', { entityKey }), variant: 'positive' });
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
      <div class="mt-8 border-t pt-8">
        <DistrictCompanies
          :district-id="district._id"
          :count="district.accountCount"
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
