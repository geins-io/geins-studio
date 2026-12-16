<script setup lang="ts">
import type {
  CompanyBuyer,
  SalesRepPerson,
  SchemaFormFieldOption,
} from '#shared/types';

const props = defineProps<{
  organizationName: string;
  /** The organisation's linked company, whose people it offers. */
  companyId: string;
  companyName: string;
  /** Storefront logins the page's reps and drafts already use, lowercase (`salesRepTakenEmails`). */
  takenEmails: Set<string>;
}>();
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{
  /** Add new: the host closes the dialog and opens a new rep. */
  'add-new': [];
  /** The people picked: the host adds a draft rep for each and closes the dialog. */
  'add-people': [people: SalesRepPerson[]];
}>();

const { t } = useI18n();
const { customerApi } = useGeinsRepository();
const { geinsLogError } = useGeinsLog(
  'components/sales-organization/SalesOrganizationRepDialogAdd',
);

const mode = ref('new');
const choosing = computed(() => mode.value === 'existing');
const modeOptions = computed<SchemaFormFieldOption[]>(() => [
  {
    value: 'new',
    label: t('sales_organisations.add_rep_new'),
    description: t('sales_organisations.add_rep_new_description'),
    icon: 'UserPlus',
  },
  {
    value: 'existing',
    label: t('sales_organisations.add_rep_existing', {
      company: props.companyName,
    }),
    description: t('sales_organisations.add_rep_existing_description'),
    icon: 'Building2',
  },
]);

const buyers = ref<CompanyBuyer[]>([]);
const loading = ref(false);
const error = ref(false);
// A slow answer from an earlier open mustn't replace a newer one.
let request = 0;
const load = async () => {
  const current = ++request;
  loading.value = true;
  error.value = false;
  try {
    const company = await customerApi.company.get(props.companyId, {
      fields: ['buyers'],
    });
    if (current !== request) return;
    buyers.value = Array.isArray(company?.buyers) ? company.buyers : [];
  } catch (err) {
    if (current !== request) return;
    geinsLogError('failed to fetch the company people:', err);
    buyers.value = [];
    error.value = true;
  } finally {
    if (current === request) loading.value = false;
  }
};

const picked = ref<string[]>([]);
const search = ref('');

// Each open starts over and reads the company's people again.
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    mode.value = 'new';
    picked.value = [];
    search.value = '';
    buyers.value = [];
    if (props.companyId) load();
  },
  { immediate: true },
);

const people = computed(() => salesRepPeople(buyers.value, props.takenEmails));
const free = computed(() => people.value.filter((person) => !person.taken));
// The search narrows the list only: "Everyone" still means everyone.
const shown = computed(() => filterSalesRepPeople(people.value, search.value));

const keyOf = (person: SalesRepPerson) => person.email.toLowerCase();
const isPicked = (person: SalesRepPerson) =>
  picked.value.includes(keyOf(person));
const pickedPeople = computed(() => free.value.filter(isPicked));
const allPicked = computed(
  () =>
    free.value.length > 0 && pickedPeople.value.length === free.value.length,
);

const toggle = (person: SalesRepPerson, on: boolean) => {
  const key = keyOf(person);
  picked.value = on
    ? [...picked.value, key]
    : picked.value.filter((k) => k !== key);
};
const toggleAll = () => {
  picked.value = allPicked.value ? [] : free.value.map(keyOf);
};

const addLabel = computed(() => {
  const count = pickedPeople.value.length;
  return count > 1
    ? t('add_nr_of_entity', { entityKey: 'sales_rep', count }, count)
    : t('add_entity', { entityKey: 'sales_rep' });
});
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {{ t('add_entity', { entityKey: 'sales_rep' }) }}
        </DialogTitle>
        <DialogDescription>
          {{
            t('sales_organisations.add_rep_description', {
              name: organizationName,
              company: companyName,
            })
          }}
        </DialogDescription>
      </DialogHeader>

      <FormInputRadioCards v-model="mode" :options="modeOptions" :columns="1" />

      <template v-if="choosing">
        <div v-if="loading" class="space-y-1 rounded-lg border px-3 py-2">
          <div v-for="i in 3" :key="i" class="flex items-center gap-3 py-2">
            <Skeleton class="size-4 rounded-sm" />
            <div class="flex flex-col gap-1.5">
              <Skeleton class="h-3.5 w-32" />
              <Skeleton class="h-3 w-44" />
            </div>
          </div>
        </div>
        <div
          v-else-if="error"
          class="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm"
        >
          <span class="text-destructive">
            {{
              t('sales_organisations.add_rep_people_error', {
                company: companyName,
              })
            }}
          </span>
          <ButtonIcon icon="retry" variant="secondary" size="sm" @click="load">
            {{ t('retry') }}
          </ButtonIcon>
        </div>
        <p v-else-if="!people.length" class="text-muted-foreground text-sm">
          {{
            t('sales_organisations.add_rep_nobody', { company: companyName })
          }}
        </p>
        <p v-else-if="!free.length" class="text-muted-foreground text-sm">
          {{
            t('sales_organisations.add_rep_all_taken', { company: companyName })
          }}
        </p>
        <!-- "Everyone" and the search stay put; only the people scroll. -->
        <div v-else class="overflow-hidden rounded-lg border">
          <label
            class="hover:bg-muted/50 flex cursor-pointer items-center gap-3 border-b px-3 py-2.5"
          >
            <Checkbox
              :model-value="allPicked"
              @update:model-value="toggleAll"
            />
            <span class="flex-1 text-sm font-medium">
              {{
                t('sales_organisations.add_rep_everyone', {
                  company: companyName,
                })
              }}
            </span>
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ free.length }}
            </span>
          </label>
          <div class="relative border-b px-3 py-2">
            <Input
              size="md"
              class="w-full pl-8"
              :input-class="search ? 'pr-8' : ''"
              :placeholder="t('sales_organisations.add_rep_search')"
              :model-value="search"
              @update:model-value="search = String($event)"
            >
              <template v-if="search" #icon>
                <button
                  type="button"
                  class="text-muted-foreground hover:text-foreground"
                  :aria-label="t('clear_search')"
                  @click="search = ''"
                >
                  <LucideX class="size-3.5" />
                </button>
              </template>
            </Input>
            <span
              class="absolute inset-y-0 start-3 flex items-center justify-center px-3"
            >
              <LucideSearch class="text-foreground size-4" aria-hidden="true" />
            </span>
          </div>
          <div class="max-h-60 divide-y overflow-y-auto">
            <p
              v-if="!shown.length"
              class="text-muted-foreground px-3 py-3 text-sm"
            >
              {{ t('sales_organisations.add_rep_no_match', { query: search }) }}
            </p>
            <label
              v-for="person in shown"
              :key="keyOf(person)"
              :class="
                cn(
                  'flex items-center gap-3 px-3 py-2.5',
                  !person.taken && 'hover:bg-muted/50 cursor-pointer',
                )
              "
            >
              <Checkbox
                :model-value="person.taken || isPicked(person)"
                :disabled="person.taken"
                @update:model-value="toggle(person, !!$event)"
              />
              <span class="min-w-0 flex-1">
                <span v-if="fullName(person)" class="block truncate text-sm">
                  {{ fullName(person) }}
                </span>
                <span class="text-muted-foreground block truncate text-xs">
                  {{ person.email }}
                </span>
              </span>
              <Badge v-if="person.taken" variant="secondary" size="sm">
                {{ t('sales_organisations.add_rep_taken') }}
              </Badge>
            </label>
          </div>
        </div>
      </template>

      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ t('cancel') }}
        </Button>
        <Button
          v-if="choosing"
          :disabled="!pickedPeople.length"
          @click="emit('add-people', pickedPeople)"
        >
          {{ addLabel }}
        </Button>
        <Button v-else @click="emit('add-new')">
          {{ t('continue') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
