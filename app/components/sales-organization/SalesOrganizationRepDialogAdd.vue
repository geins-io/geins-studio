<script setup lang="ts">
import type {
  CompanyBuyer,
  PickListOption,
  SalesRepPerson,
  SalesRepPick,
  SchemaFormFieldOption,
} from '#shared/types';

const props = defineProps<{
  organizationName: string;
  /** The organisation's linked company, whose people it offers; empty for none. */
  companyId: string;
  companyName: string;
  /** Storefront logins that already belong to a rep or a draft, lowercase (`useSalesRepStudioUsers().takenEmails`). */
  takenEmails: Set<string>;
  /** The merchant's Studio users, those already a rep marked `taken`. */
  studioUsers: SalesRepPick[];
  studioUsersLoading?: boolean;
  studioUsersError?: boolean;
}>();
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{
  /** Add new: the host closes the dialog and opens a new rep. */
  'add-new': [];
  /** The people picked: the host adds a draft rep for each and closes the dialog. */
  'add-people': [people: SalesRepPerson[]];
  /** The Studio users picked, by id: the host adds a draft rep for each and closes the dialog. */
  'add-studio-users': [apiUsernames: string[]];
  /** The Studio users are needed, or a failed load should be retried. */
  'load-studio-users': [];
}>();

const { t } = useI18n();
const { customerApi } = useGeinsRepository();
const { geinsLogError } = useGeinsLog(
  'components/sales-organization/SalesOrganizationRepDialogAdd',
);

const mode = ref('new');
const choosing = computed(() => mode.value !== 'new');
const modeOptions = computed<SchemaFormFieldOption[]>(() => [
  {
    value: 'new',
    label: t('sales_organisations.add_rep_new'),
    description: t('sales_organisations.add_rep_new_description'),
    icon: 'UserPlus',
  },
  ...(props.companyId
    ? [
        {
          value: 'existing',
          label: t('sales_organisations.add_rep_existing', {
            company: props.companyName,
          }),
          description: t('sales_organisations.add_rep_existing_description'),
          icon: 'Building2',
        },
      ]
    : []),
  {
    value: 'studio',
    label: t('sales_organisations.add_rep_studio'),
    description: t('sales_organisations.add_rep_studio_description'),
    icon: 'UsersRound',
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
// The other list's picks don't carry over, and the Studio users load only once
// someone asks for them.
watch(mode, (value) => {
  picked.value = [];
  if (value === 'studio') emit('load-studio-users');
});

// Each open starts over and reads the company's people again.
watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    mode.value = 'new';
    picked.value = [];
    buyers.value = [];
    if (props.companyId) load();
  },
  { immediate: true },
);

const people = computed(() => salesRepPeople(buyers.value, props.takenEmails));
const peoplePicks = computed(() => salesRepPersonPicks(people.value));
const list = computed(() =>
  mode.value === 'studio'
    ? {
        entityKey: 'user',
        picks: props.studioUsers,
        loading: props.studioUsersLoading,
        error: props.studioUsersError,
        everyoneText: t('sales_organisations.add_rep_studio_everyone'),
        nobodyText: t('sales_organisations.add_rep_studio_nobody'),
        allTakenText: t('sales_organisations.add_rep_studio_all_taken'),
      }
    : {
        entityKey: 'sales_organisations.person',
        picks: peoplePicks.value,
        loading: loading.value,
        error: error.value,
        everyoneText: t('sales_organisations.add_rep_everyone', {
          company: props.companyName,
        }),
        nobodyText: t('sales_organisations.add_rep_nobody', {
          company: props.companyName,
        }),
        allTakenText: t('sales_organisations.add_rep_all_taken', {
          company: props.companyName,
        }),
      },
);
// After a failed load who's taken may be unknown, so nobody counts as picked.
const picks = computed(() => (list.value.error ? [] : list.value.picks));
const pickOptions = computed<PickListOption[]>(() =>
  picks.value.map((pick) => ({
    value: pick.key,
    label: pick.name || pick.email,
    description: pick.name ? pick.email : undefined,
    locked: pick.taken,
    note: pick.taken ? t('sales_organisations.add_rep_taken') : undefined,
  })),
);
const retry = () => {
  if (mode.value === 'studio') emit('load-studio-users');
  else load();
};

// By key, and never a taken one: the lists can change while the dialog is open.
const pickedKeys = computed(() =>
  picks.value
    .filter((pick) => !pick.taken && picked.value.includes(pick.key))
    .map((pick) => pick.key),
);

const add = () => {
  if (mode.value === 'studio') {
    emit('add-studio-users', pickedKeys.value);
    return;
  }
  const keys = new Set(pickedKeys.value);
  emit(
    'add-people',
    people.value.filter((person) => keys.has(person.email.toLowerCase())),
  );
};

const addLabel = computed(() => {
  const count = pickedKeys.value.length;
  return count > 1
    ? t('add_nr_of_entity', { entityKey: 'sales_rep', count }, count)
    : t('add_entity', { entityKey: 'sales_rep' });
});
</script>

<template>
  <Dialog v-model:open="open">
    <!-- Only the middle scrolls, so the header and the buttons stay in view. -->
    <DialogContent
      class="max-h-[85vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg"
    >
      <DialogHeader>
        <DialogTitle>
          {{ t('add_entity', { entityKey: 'sales_rep' }) }}
        </DialogTitle>
        <DialogDescription>
          {{
            companyId
              ? t('sales_organisations.add_rep_description', {
                  name: organizationName,
                  company: companyName,
                })
              : t('sales_organisations.add_rep_description_unlinked')
          }}
        </DialogDescription>
      </DialogHeader>

      <div class="-mx-1 overflow-y-auto px-1">
        <FormInputRadioCards
          v-model="mode"
          :options="modeOptions"
          :columns="1"
          class="gap-3"
        >
          <template #after>
            <FormInputPickList
              v-if="choosing"
              v-model="picked"
              :entity-key="list.entityKey"
              :options="pickOptions"
              :loading="list.loading"
              :error="list.error"
              :all-label="list.everyoneText"
              :empty-text="list.nobodyText"
              :all-locked-text="list.allTakenText"
              @retry="retry"
            />
          </template>
        </FormInputRadioCards>
      </div>

      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ t('cancel') }}
        </Button>
        <Button v-if="choosing" :disabled="!pickedKeys.length" @click="add">
          {{ addLabel }}
        </Button>
        <Button v-else @click="emit('add-new')">
          {{ t('continue') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
