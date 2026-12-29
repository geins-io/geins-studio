import type {
  CustomerOrder,
  Order,
  ColumnOptions,
  OrderBatchQuery,
  BatchQueryResult,
  CustomerPriceList,
  CustomerCompany,
  CompanyBuyer,
} from '#shared/types';
import type { ColumnDef } from '@tanstack/vue-table';

interface UseCompanyOrdersReturnType {
  ordersList: Ref<CustomerOrder[]>;
  ordersLoading: Ref<boolean>;
  ordersError: Ref<boolean>;
  orderColumns: ComputedRef<ColumnDef<CustomerOrder>[]>;
  columnOptionsOrders: ColumnOptions<CustomerOrder>;
  fetchOrders: (
    orderSelectionQuery?: OrderBatchQuery,
    orderApiOptions?: OrderApiOptions,
    allPriceLists?: CustomerPriceList[],
    allCompanies?: CustomerCompany[],
    allBuyers?: CompanyBuyer[],
  ) => Promise<void>;
  transformOrdersForList: (
    orders: Order[],
    allPriceLists?: CustomerPriceList[],
    allCompanies?: CustomerCompany[],
    allBuyers?: CompanyBuyer[],
  ) => CustomerOrder[];
  getBuyerNameByEmail: (email: string, allBuyers: CompanyBuyer[]) => string;
}

/**
 * Composable for managing company orders data and table display.
 *
 * Provides utilities for fetching, transforming, and displaying company orders
 * with proper formatting, column configuration, and reactive state management.
 *
 * @returns {UseCompanyOrdersReturnType} - An object containing company orders state and utilities
 * @property {Ref<CustomerOrder[]>} ordersList - Reactive list of customer orders
 * @property {Ref<boolean>} ordersLoading - True while orders are being fetched
 * @property {Ref<boolean>} ordersError - True when the last order fetch failed
 * @property {ComputedRef} orderColumns - Computed column definitions for orders table
 * @property {object} columnOptionsOrders - Column configuration options for orders
 * @property {function} fetchOrders - Fetches orders from API with filtering and transformation, newest first
 * @property {function} transformOrdersForList - Transforms API orders to display format
 * @property {function} getBuyerNameByEmail - Gets buyer display name by email or returns email if not found
 */
export const useCompanyOrders = (): UseCompanyOrdersReturnType => {
  const { orderApi } = useGeinsRepository();
  const { t } = useI18n();
  const accountStore = useAccountStore();
  const { convertToPrice } = usePrice();
  const { getColumns: getOrderColumns } = useColumns<CustomerOrder>();
  const { batchQueryNoPagination } = useBatchQuery();
  const { geinsLogError } = useGeinsLog('composables/useCompanyOrders.ts');

  // Reactive state
  const ordersList = ref<CustomerOrder[]>([]);
  const ordersLoading = ref(false);
  const ordersError = ref(false);
  // Map order ID → raw channel ID for re-resolution when channels load
  const _channelIdMap = new Map<string, string>();

  // Column configuration for orders table
  const columnOptionsOrders: ColumnOptions<CustomerOrder> = {
    columnTitles: {
      sumIncVat: 'Sum (inc vat)',
      sumExVat: 'Sum (ex vat)',
      priceLists: t('price_list', 2),
    },
    columnTypes: {
      sumIncVat: 'currency',
      sumExVat: 'currency',
      created: 'date',
      priceLists: 'tooltip',
      buyer: 'tooltip',
    },
  };

  // Computed for reactive columns
  const orderColumns = computed(() => {
    if (ordersList.value.length === 0) return [];
    const columns = getOrderColumns(ordersList.value, columnOptionsOrders);
    return columns;
  });

  const getBuyerNameByEmail = (
    email: string,
    allBuyers: CompanyBuyer[],
  ): string => {
    const buyer = allBuyers.find((b) => b._id === email);
    if (buyer) {
      return fullName(buyer);
    }
    return email;
  };

  // Re-resolve channel names when channels finish loading
  watch(
    () => accountStore.channels,
    (channels) => {
      if (channels.length && _channelIdMap.size) {
        ordersList.value = ordersList.value.map((order) => ({
          ...order,
          channel: accountStore.getChannelNameById(
            _channelIdMap.get(order._id) ?? '',
          ),
        }));
      }
    },
  );

  // Transform orders from API format to display format
  const transformOrdersForList = (
    orders: Order[],
    allPriceLists?: CustomerPriceList[],
    allCompanies?: CustomerCompany[],
    allBuyers?: CompanyBuyer[],
  ): CustomerOrder[] => {
    _channelIdMap.clear();
    orders.forEach((order) => _channelIdMap.set(order._id, order.channel));
    return orders.map((order) => ({
      _id: order._id,
      created: order.dateCreated,
      channel: accountStore.getChannelNameById(order.channel),
      ...(allBuyers && {
        buyer: {
          displayValue: getBuyerNameByEmail(order.email, allBuyers),
          contentValue: [order.email],
          disabled: getBuyerNameByEmail(order.email, allBuyers) === order.email,
        },
      }),
      ...(order.itemCount && { items: order.itemCount }),
      sumIncVat: convertToPrice(order.sumIncVat, order.currency),
      sumExVat: convertToPrice(order.sumExVat, order.currency),
      ...(allPriceLists && {
        priceLists: createTooltip({
          items: order.priceLists,
          entityKey: 'price_list',
          formatter: (group) =>
            `${getEntityNameById(group._id, allPriceLists)}`,
          t,
        }),
      }),
      ...(allCompanies && {
        customerCompany: getEntityNameById(
          order.wholesaleAccountId,
          allCompanies,
        ),
      }),
      status: order.status,
    }));
  };

  // Fetch orders for a specific customer company
  const fetchOrders = async (
    orderSelectionQuery?: OrderBatchQuery,
    orderApiOptions?: OrderApiOptions,
    allPriceLists?: CustomerPriceList[],
    allCompanies?: CustomerCompany[],
    allBuyers?: CompanyBuyer[],
  ): Promise<void> => {
    ordersLoading.value = true;
    ordersError.value = false;
    try {
      const ordersData = ref<BatchQueryResult<Order> | null>(null);

      // A read over POST; the table's error state reports the failure instead.
      ordersData.value = await orderApi.query(
        { ...orderSelectionQuery, ...batchQueryNoPagination.value },
        orderApiOptions,
        { suppressErrorToast: true },
      );

      if (ordersData.value) {
        // The order query has no sort option, so newest first is set here.
        const newestFirst = [...ordersData.value.items].sort(
          (a, b) =>
            new Date(b.dateCreated).getTime() -
            new Date(a.dateCreated).getTime(),
        );
        ordersList.value = transformOrdersForList(
          newestFirst,
          allPriceLists,
          allCompanies,
          allBuyers,
        );
      }
    } catch (error) {
      geinsLogError('failed to fetch orders', error);
      ordersList.value = [];
      ordersError.value = true;
    } finally {
      ordersLoading.value = false;
    }
  };

  return {
    // State
    ordersList,
    ordersLoading,
    ordersError,
    orderColumns,
    columnOptionsOrders,

    // Methods
    getBuyerNameByEmail,
    fetchOrders,
    transformOrdersForList,
  };
};
