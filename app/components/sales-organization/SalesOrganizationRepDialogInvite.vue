<script setup lang="ts">
import { useToast } from '@/components/ui/toast/use-toast';

const props = withDefaults(
  defineProps<{
    salesRepId: string;
    /** The rep's storefront login, which gets the email. */
    email: string;
    /** An invite already went out in this session. */
    again?: boolean;
  }>(),
  { again: false },
);
const open = defineModel<boolean>('open', { default: false });
const emit = defineEmits<{ sent: [] }>();

const { t } = useI18n();
const { toast } = useToast();
const { customerApi } = useGeinsRepository();
const { geinsLogError } = useGeinsLog(
  'components/sales-organization/SalesOrganizationRepDialogInvite.vue',
);
const accountStore = useAccountStore();
const {
  channels,
  currentChannel,
  languages: allLanguages,
} = storeToRefs(accountStore);

const channelId = ref<string>();
const language = ref<string>();
const sending = ref(false);

const channel = computed(() =>
  channels.value.find((c) => c._id === channelId.value),
);
const channelName = (id: string) => {
  const c = channels.value.find((ch) => ch._id === id);
  return c?.name || c?.identifier || id;
};
// The channel's active languages. Its list may lack names; the account's has them.
const languageOptions = computed(() =>
  (channel.value?.languages ?? [])
    .filter((lang) => lang.active)
    .map((lang) => ({
      value: lang._id,
      label:
        lang.name ||
        allLanguages.value.find((l) => l._id === lang._id)?.name ||
        lang._id,
    })),
);

// The channel's default language, if it's offered.
const pickLanguage = () => {
  const offered = languageOptions.value.map((option) => option.value);
  const fallback = channel.value?.defaultLanguage ?? '';
  language.value = offered.includes(fallback) ? fallback : offered[0];
};
watch(channel, pickLanguage);

// Each open starts from the channel Studio is set to, or the first.
watch(
  open,
  async (value) => {
    if (!value) return;
    if (!channels.value.length) {
      try {
        await accountStore.fetchChannels();
      } catch (err) {
        geinsLogError('failed to fetch channels:', err);
      }
    }
    channelId.value = currentChannel.value?._id ?? channels.value[0]?._id;
    pickLanguage();
  },
  { immediate: true },
);

// A failure stays open; the global API error toast says why.
const send = async () => {
  if (!channelId.value) return;
  sending.value = true;
  try {
    await customerApi.salesRep.id(props.salesRepId).invite({
      channelId: channelId.value,
      ...(language.value && { language: language.value }),
    });
    toast({
      title: t('entity_sent', { entityKey: 'invite' }),
      description: t('sales_organisations.invite_sent_description', {
        email: props.email,
        channel: channelName(channelId.value),
      }),
      variant: 'positive',
    });
    emit('sent');
    open.value = false;
  } catch (err) {
    geinsLogError('failed to send invite:', err);
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>
          {{
            again
              ? $t('sales_organisations.invite_again_title')
              : $t('send_entity', { entityKey: 'invite' })
          }}
        </DialogTitle>
        <DialogDescription>
          {{ $t('sales_organisations.invite_description', { email }) }}
        </DialogDescription>
      </DialogHeader>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="space-y-2">
          <Label>{{ $t('channel') }}</Label>
          <Select v-model="channelId" :disabled="sending">
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="c in channels" :key="c._id" :value="c._id">
                {{ c.name || c.identifier }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="space-y-2">
          <Label>{{ $t('language') }}</Label>
          <Select
            v-model="language"
            :disabled="sending || !languageOptions.length"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                v-for="option in languageOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" @click="open = false">
          {{ $t('cancel') }}
        </Button>
        <Button :disabled="!channelId" :loading="sending" @click="send">
          {{ $t('send') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
