<script setup lang="ts">
import { TableMode, type CustomerCompany } from '#shared/types';
import { greetingPeriod } from '@/lib/dashboard';
import { LucidePackage } from '#components';

definePageMeta({
  layout: 'default',
  title: 'Welcome',
});

const { customerApi } = useGeinsRepository();
const { ordersList, ordersLoading, ordersError, orderColumns, fetchOrders } =
  useCompanyOrders();

const { data: allCompanies, error } = await useAsyncData<CustomerCompany[]>(
  'customer-companies',
  () => customerApi.company.list({ fields: ['salesreps', 'buyers'] }),
);

if (!allCompanies.value || error.value) {
  allCompanies.value = [];
}

const orderSelectionQuery: OrderBatchQuery = {
  include: [
    {
      selections: [
        {
          condition: SelectorCondition.And,
          orderTypes: ['wholesale'],
        },
      ],
    },
  ],
};

const loadOrders = async () => {
  await fetchOrders(
    orderSelectionQuery,
    undefined,
    undefined,
    allCompanies.value ?? [],
  );
};

if (allCompanies.value.length === 0) {
  ordersList.value = [];
} else {
  await loadOrders();
}

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());

// A minute tick, so the greeting follows the day while the page stays open
const { now } = useLiveClock(true, 60_000);

const greeting = computed(() => {
  const period = t(
    `dashboards.greeting.${greetingPeriod(new Date(now.value))}`,
  );
  const name = user.value?.firstName;
  return name
    ? t('dashboards.greeting_named', { greeting: period, name })
    : period;
});

const breadcrumbsStore = useBreadcrumbsStore();
breadcrumbsStore.setShowBreadcrumbs(false);
</script>

<template>
  <div class="max-w-full sm:p-4">
    <ContentHeader :title="greeting" />

    <!-- Main content area -->
    <div class="space-y-8">
      <!-- Wholesale quick access section -->
      <div>
        <div class="mt-6 mb-6 sm:mt-10">
          <ContentCardHeader
            title="Quick access"
            description="Quick access company management, pricing, and product access."
            size="md"
          />
        </div>

        <!-- Quick access cards grid -->
        <div class="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-4">
          <ContentCardLinked
            title="Create a new company"
            description="Create a new company"
            link="/customers/companies/new"
            link-type="create"
          />

          <!-- Companies card -->
          <ContentCardLinked
            title="Companies"
            description="Manage existing companies"
            link="/customers/companies"
            link-type="list"
          />

          <!-- Create a new price list card -->
          <ContentCardLinked
            title="Create a new price list"
            description="Create a new price list"
            link="/pricing/price-lists/new"
            link-type="create"
          />

          <!-- Price lists card -->
          <ContentCardLinked
            title="Price lists"
            description="Manage existing price lists"
            link="/pricing/price-lists"
            link-type="list"
          />
        </div>
      </div>

      <!-- Latest Wholesale orders section -->
      <div>
        <div class="mt-10 mb-6">
          <ContentCardHeader
            title="Latest company orders"
            description="The most recent orders placed by buyers linked to a company."
            size="md"
          />
        </div>
        <TableView
          :columns="orderColumns"
          :data="ordersList"
          entity-key="order"
          :page-size="10"
          :mode="TableMode.Simple"
          :empty-icon="LucidePackage"
          :loading="ordersLoading"
          :error="ordersError"
          :on-retry="loadOrders"
        />
      </div>
    </div>
  </div>
</template>
