<script setup lang="ts">
import { useSidebar } from '@/components/ui/sidebar';

const { appVersion, gitSha } = useRuntimeConfig().public;

const { geinsLogError } = useGeinsLog('components/../LayoutSidebarUser.vue');
const { t } = useI18n();
const { session, setAccount, logout } = useGeinsAuth();
const userStore = useUserStore();
const { showErrorToast } = usePageError();
const {
  user,
  userName,
  userInitials,
  userEmail,
  userAccounts,
  currentAccountName,
  hasMultipleAccounts,
} = storeToRefs(userStore);

const colorMode = useColorMode();
const setColorMode = () => {
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark';
};

const { isMobile } = useSidebar();

const setNewAccount = async (accountKey: string) => {
  const { ok, status } = await setAccount(accountKey);
  if (ok) {
    window.location.href = '/';
    return;
  }
  geinsLogError(`switching account failed (${status})`);
  if (status === 403) {
    // No longer a member: reload the list without that account.
    void userStore.init();
    showErrorToast(
      t('auth.account_not_allowed_title'),
      t('auth.account_not_allowed_description'),
    );
    return;
  }
  showErrorToast();
};
</script>

<template>
  <SidebarMenu>
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <SidebarMenuButton
            size="lg"
            class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <template v-if="user">
              <Avatar class="mr-1 size-8 rounded-lg">
                <AvatarFallback class="rounded-lg">
                  {{ userInitials }}
                </AvatarFallback>
              </Avatar>
              <div class="grid flex-1 text-left text-sm leading-tight">
                <span v-if="userName" class="truncate font-semibold">
                  {{ userName }}
                </span>
                <span class="truncate text-xs">{{ userEmail }}</span>
              </div>
            </template>
            <template v-else>
              <!-- Loading, or retrying a failed load; the menu stays usable -->
              <Skeleton class="mr-1 size-8 shrink-0 rounded-lg" />
              <div class="grid flex-1 gap-1.5">
                <Skeleton class="h-3.5 w-24 rounded-md" />
                <Skeleton class="h-3 w-32 rounded-md" />
              </div>
            </template>
            <LucideEllipsisVertical class="ml-auto size-4" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          class="w-[--reka-dropdown-menu-trigger-width] min-w-56 rounded-lg"
          :side="isMobile ? 'bottom' : 'right'"
          align="end"
          :side-offset="4"
        >
          <DropdownMenuLabel v-if="user" class="p-0 font-normal">
            <div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
              <Avatar class="mr-1 size-8 rounded-lg">
                <AvatarFallback class="rounded-lg border">
                  {{ userInitials }}
                </AvatarFallback>
              </Avatar>
              <div class="grid flex-1 text-left text-sm leading-tight">
                <span v-if="userName" class="truncate font-semibold">
                  {{ userName }}
                </span>
                <span class="truncate text-xs">{{ userEmail }}</span>
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator v-if="hasMultipleAccounts" />
          <DropdownMenuSub v-if="hasMultipleAccounts">
            <DropdownMenuSubTrigger class="text-xs">
              <BrandLogoSymbol class="mr-2 size-4" :font-controlled="false" />
              {{ currentAccountName }}
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent class="max-h-[50vh] overflow-auto">
                <DropdownMenuItem
                  v-for="account in userAccounts"
                  :key="account.accountKey"
                  @click="setNewAccount(account.accountKey)"
                >
                  <span class="pr-2">
                    {{ account.name }}
                  </span>
                  <LucideCheck
                    v-if="account.accountKey === session?.accountKey"
                    class="ml-auto"
                  />
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>

          <DropdownMenuSeparator v-if="user" />
          <DropdownMenuGroup>
            <DropdownMenuItem as-child>
              <NuxtLink :to="`/account/profile`">
                <LucideUser class="mr-2 size-4" />
                <span>{{ $t('user_account') }}</span>
              </NuxtLink>
            </DropdownMenuItem>
            <DropdownMenuItem @click="logout()">
              <LucideLogOut class="mr-2 size-4" />
              <span>{{ $t('log_out') }}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem @click="setColorMode">
            <LucideSun class="mr-2 hidden size-4 dark:block" />
            <LucideMoonStar class="mr-2 size-4 dark:hidden" />
            <span class="dark:hidden">{{ $t('dark_mode') }}</span>
            <span class="hidden dark:block">{{ $t('light_mode') }}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <div
            class="text-muted-foreground/60 px-2 py-1.5 text-[10px] select-all"
          >
            v{{ appVersion }}
            <span v-if="gitSha !== 'dev'" class="ml-1 font-mono">
              ({{ String(gitSha).slice(0, 7) }})
            </span>
            <span v-else class="ml-1 font-mono">(dev)</span>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  </SidebarMenu>
</template>
