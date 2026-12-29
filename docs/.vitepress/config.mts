import { defineConfig } from 'vitepress';

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: 'Geins Studio - Developer Docs',
  description: 'Geins Studio - Developer Docs',
  lastUpdated: true,
  head: [['link', { rel: 'icon', href: '/favicon.ico' }]],
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    siteTitle: 'Geins Studio',
    logo: {
      light: '/geins-g.svg',
      dark: '/geins-g-white.svg',
      alt: 'Geins Studio - Developer Docs',
    },
    search: {
      provider: 'local',
    },
    outline: 'deep',
    nav: [
      { text: 'Home', link: '/' },
      { text: 'Docs', link: '/introduction/what-is-geins-studio' },
      {
        text: 'Geins Studio',
        link: 'https://geins.studio',
        target: '_blank',
      },
    ],
    socialLinks: [
      {
        icon: 'github',
        link: 'https://github.com/geins-io/geins-studio',
      },
    ],
    sidebar: [
      {
        text: 'Introduction',
        items: [
          {
            text: 'What is Geins Studio?',
            link: '/introduction/what-is-geins-studio',
          },
          { text: 'Getting Started', link: '/introduction/getting-started' },
          { text: 'Features', link: '/introduction/features' },
        ],
      },
      {
        text: 'Concepts',
        items: [
          { text: 'Entities', link: '/concepts/entities' },
          { text: 'Authentication', link: '/concepts/authentication' },
          { text: 'API Repositories', link: '/concepts/api-repositories' },
          { text: 'List queries', link: '/concepts/list-queries' },
          { text: 'Background jobs', link: '/concepts/background-jobs' },
          { text: 'Security headers', link: '/concepts/security-headers' },
        ],
      },
      {
        text: 'Composables',
        collapsed: true,
        items: [
          {
            text: 'API ',
            items: [
              { text: 'useBatchQuery', link: '/composables/useBatchQuery.md' },
              { text: 'useBulkRunner', link: '/composables/useBulkRunner.md' },
              { text: 'useGeinsApi', link: '/composables/useGeinsApi.md' },
              {
                text: 'useGeinsRepository',
                link: '/composables/useGeinsRepository.md',
              },
            ],
          },
          {
            text: 'Data Tables',
            items: [
              { text: 'useColumns', link: '/composables/useColumns.md' },
              {
                text: 'useListFilters',
                link: '/composables/useListFilters.md',
              },
              { text: 'useListQuery', link: '/composables/useListQuery.md' },
              {
                text: 'useRefetchDim',
                link: '/composables/useRefetchDim.md',
              },
              { text: 'useTable', link: '/composables/useTable.md' },
            ],
          },
          {
            text: 'Entity Management',
            items: [
              {
                text: 'useDeleteDialog',
                link: '/composables/useDeleteDialog.md',
              },
              { text: 'useEntityEdit', link: '/composables/useEntityEdit.md' },
              {
                text: 'useEntityEditSummary',
                link: '/composables/useEntityEditSummary.md',
              },
              { text: 'useSelector', link: '/composables/useSelector.md' },
              {
                text: 'useStepManagement',
                link: '/composables/useStepManagement.md',
              },
              { text: 'useSubPage', link: '/composables/useSubPage.md' },
              {
                text: 'useUnsavedChanges',
                link: '/composables/useUnsavedChanges.md',
              },
            ],
          },

          {
            text: 'Global',
            items: [
              { text: 'useGeinsAuth', link: '/composables/useGeinsAuth.md' },
              { text: 'useDate', link: '/composables/useDate.md' },
              { text: 'useGeinsImage', link: '/composables/useGeinsImage.md' },
              { text: 'useGeinsLog', link: '/composables/useGeinsLog.md' },
              { text: 'useLucideIcon', link: '/composables/useLucideIcon.md' },
              { text: 'useAppLayout', link: '/composables/useAppLayout.md' },
              {
                text: 'useBackgroundJobs',
                link: '/composables/useBackgroundJobs.md',
              },
              { text: 'useNavigation', link: '/composables/useNavigation.md' },
              { text: 'usePageError', link: '/composables/usePageError.md' },
              { text: 'usePageTitle', link: '/composables/usePageTitle.md' },
              { text: 'usePollWhile', link: '/composables/usePollWhile.md' },
              { text: 'usePrice', link: '/composables/usePrice.md' },
              {
                text: 'useUserRouteCookie',
                link: '/composables/useUserRouteCookie.md',
              },
              { text: 'usePanelStack', link: '/composables/usePanelStack.md' },
              { text: 'usePanelDirty', link: '/composables/usePanelDirty.md' },
              {
                text: 'usePendingCommits',
                link: '/composables/usePendingCommits.md',
              },
              { text: 'useAssetActions', link: '/composables/useAssetActions.md' },
              {
                text: 'useAssetLabelLimits',
                link: '/composables/useAssetLabelLimits.md',
              },
              {
                text: 'useAssetStorage',
                link: '/composables/useAssetStorage.md',
              },
              {
                text: 'useAssetZipDownload',
                link: '/composables/useAssetZipDownload.md',
              },
              {
                text: 'useProductMatch',
                link: '/composables/useProductMatch.md',
              },
              { text: 'useAssetType', link: '/composables/useAssetType.md' },
              {
                text: 'useAssetListFilters',
                link: '/composables/useAssetListFilters.md',
              },
              {
                text: 'useAssetPicker',
                link: '/composables/useAssetPicker.md',
              },
              { text: 'useFolders', link: '/composables/useFolders.md' },
              {
                text: 'useUploadWizard',
                link: '/composables/useUploadWizard.md',
              },
              { text: 'useSkeleton', link: '/composables/useSkeleton.md' },
            ],
          },
          {
            text: 'Dashboard',
            items: [
              { text: 'useDashboard', link: '/composables/useDashboard.md' },
              {
                text: 'useDashboardStorage',
                link: '/composables/useDashboardStorage.md',
              },
              {
                text: 'useDashboardQuotations',
                link: '/composables/useDashboardQuotations.md',
              },
              {
                text: 'useDashboardExecutions',
                link: '/composables/useDashboardExecutions.md',
              },
              {
                text: 'useDashboardAttention',
                link: '/composables/useDashboardAttention.md',
              },
              {
                text: 'useDashboardFilters',
                link: '/composables/useDashboardFilters.md',
              },
              {
                text: 'useDashboardCompanyOrders',
                link: '/composables/useDashboardCompanyOrders.md',
              },
            ],
          },
          {
            text: 'Orders',
            items: [
              {
                text: 'useCompanyOrders',
                link: '/composables/useCompanyOrders.md',
              },
              {
                text: 'useCustomerCompanies',
                link: '/composables/useCustomerCompanies.md',
              },
              {
                text: 'useCompanyPriceLists',
                link: '/composables/useCompanyPriceLists.md',
              },
              {
                text: 'useSalesDistricts',
                link: '/composables/useSalesDistricts.md',
              },
              {
                text: 'useSalesDistrictDelete',
                link: '/composables/useSalesDistrictDelete.md',
              },
              {
                text: 'useSalesDistrictCompanies',
                link: '/composables/useSalesDistrictCompanies.md',
              },
              {
                text: 'useCompanySales',
                link: '/composables/useCompanySales.md',
              },
              {
                text: 'useCompanySalesFilters',
                link: '/composables/useCompanySalesFilters.md',
              },
              {
                text: 'useCompanyOptions',
                link: '/composables/useCompanyOptions.md',
              },
              {
                text: 'useSalesOrganizationReps',
                link: '/composables/useSalesOrganizationReps.md',
              },
              {
                text: 'useSalesRepGrantOptions',
                link: '/composables/useSalesRepGrantOptions.md',
              },
              {
                text: 'useSalesOrganizationGrants',
                link: '/composables/useSalesOrganizationGrants.md',
              },
              {
                text: 'useSalesRepStudioUsers',
                link: '/composables/useSalesRepStudioUsers.md',
              },
            ],
          },
          {
            text: 'Orchestrator',
            items: [
              {
                text: 'useExecutionErrors',
                link: '/composables/useExecutionErrors.md',
              },
            ],
          },
          {
            text: 'Wholesale',
            items: [
              {
                text: 'usePriceListProducts',
                link: '/composables/usePriceListProducts.md',
              },
              {
                text: 'usePriceListProductsTable',
                link: '/composables/usePriceListProductsTable.md',
              },
              {
                text: 'usePriceListPreview',
                link: '/composables/usePriceListPreview.md',
              },
              {
                text: 'usePriceListVolumePricing',
                link: '/composables/usePriceListVolumePricing.md',
              },
              {
                text: 'usePriceListRules',
                link: '/composables/usePriceListRules.md',
              },
              {
                text: 'usePriceListEditor',
                link: '/composables/usePriceListEditor.md',
              },
              {
                text: 'usePriceListPendingFields',
                link: '/composables/usePriceListPendingFields.md',
              },
              { text: 'useWholesale', link: '/composables/useWholesale.md' },
              {
                text: 'useWholesaleOrders',
                link: '/composables/useWholesaleOrders.md',
              },
            ],
          },
        ],
      },
      {
        text: 'Components',
        collapsed: true,
        items: [
          {
            text: 'shadcn-vue primitives',
            link: '/components/shadcn-vue.md',
          },
          { text: 'AppLoader', link: '/components/AppLoader.md' },
          {
            text: 'Buttons',
            collapsed: true,
            items: [
              {
                text: 'ButtonExport',
                link: '/components/button/ButtonExport.md',
              },
              { text: 'ButtonIcon', link: '/components/button/ButtonIcon.md' },
            ],
          },
          {
            text: 'Dialogs',
            collapsed: true,
            items: [
              {
                text: 'DialogDelete',
                link: '/components/dialog/DialogDelete.md',
              },
              {
                text: 'DialogUnsavedChanges',
                link: '/components/dialog/DialogUnsavedChanges.md',
              },
            ],
          },
          {
            text: 'Panels',
            collapsed: true,
            items: [
              { text: 'PanelEdit', link: '/components/panel/PanelEdit.md' },
              {
                text: 'PanelTranslation',
                link: '/components/panel/PanelTranslation.md',
              },
            ],
          },
          {
            text: 'Assets',
            collapsed: true,
            items: [
              { text: 'AssetCard', link: '/components/asset/AssetCard.md' },
              {
                text: 'AssetCardSkeleton',
                link: '/components/asset/AssetCardSkeleton.md',
              },
              {
                text: 'AssetPicker',
                link: '/components/asset/AssetPicker.md',
              },
              {
                text: 'AssetPickerHost',
                link: '/components/asset/AssetPickerHost.md',
              },
              {
                text: 'AssetPickerPanel',
                link: '/components/asset/AssetPickerPanel.md',
              },
              {
                text: 'AssetActionsMenu',
                link: '/components/asset/AssetActionsMenu.md',
              },
              {
                text: 'AssetStoragePanel',
                link: '/components/asset/AssetStoragePanel.md',
              },
              {
                text: 'AssetFolderDeleteDialog',
                link: '/components/asset/AssetFolderDeleteDialog.md',
              },
              {
                text: 'AssetFileRow',
                link: '/components/asset/AssetFileRow.md',
              },
              {
                text: 'AssetDropzone',
                link: '/components/asset/AssetDropzone.md',
              },
              {
                text: 'AssetFolderPicker',
                link: '/components/asset/AssetFolderPicker.md',
              },
              {
                text: 'AssetWizardManage',
                link: '/components/asset/AssetWizardManage.md',
              },
              {
                text: 'AssetWizardProductLinking',
                link: '/components/asset/AssetWizardProductLinking.md',
              },
              {
                text: 'AssetReviewRow',
                link: '/components/asset/AssetReviewRow.md',
              },
              {
                text: 'AssetLinkedProduct',
                link: '/components/asset/AssetLinkedProduct.md',
              },
              {
                text: 'AssetWizardBulkPane',
                link: '/components/asset/AssetWizardBulkPane.md',
              },
              {
                text: 'AssetWizardReview',
                link: '/components/asset/AssetWizardReview.md',
              },
              {
                text: 'AssetDetailPanel',
                link: '/components/asset/AssetDetailPanel.md',
              },
              {
                text: 'AssetUsedIn',
                link: '/components/asset/AssetUsedIn.md',
              },
              {
                text: 'AssetLinkProductsDialog',
                link: '/components/asset/AssetLinkProductsDialog.md',
              },
              {
                text: 'AssetLinkOrderDialog',
                link: '/components/asset/AssetLinkOrderDialog.md',
              },
              {
                text: 'AssetBulkLabels',
                link: '/components/asset/AssetBulkLabels.md',
              },
              {
                text: 'AssetBulkMoveFolder',
                link: '/components/asset/AssetBulkMoveFolder.md',
              },
              {
                text: 'AssetBulkLinkProducts',
                link: '/components/asset/AssetBulkLinkProducts.md',
              },
              {
                text: 'AssetFolderTree',
                link: '/components/asset/AssetFolderTree.md',
              },
              {
                text: 'AssetFolderTreeItem',
                link: '/components/asset/AssetFolderTreeItem.md',
              },
              {
                text: 'AssetFolderMoveDialog',
                link: '/components/asset/AssetFolderMoveDialog.md',
              },
              {
                text: 'AssetReplaceDialog',
                link: '/components/asset/AssetReplaceDialog.md',
              },
              {
                text: 'AssetUploadDialog',
                link: '/components/asset/AssetUploadDialog.md',
              },
              {
                text: 'AssetTypeBadge',
                link: '/components/asset/AssetTypeBadge.md',
              },
              {
                text: 'AssetThumbnail',
                link: '/components/asset/AssetThumbnail.md',
              },
            ],
          },
          {
            text: 'Product',
            collapsed: true,
            items: [
              {
                text: 'ProductThumbnail',
                link: '/components/product/ProductThumbnail.md',
              },
              {
                text: 'ProductMultiSelect',
                link: '/components/product/ProductMultiSelect.md',
              },
            ],
          },
          {
            text: 'Form',
            collapsed: true,
            items: [
              {
                text: 'Layout',
                items: [
                  { text: 'FormGrid', link: '/components/form/FormGrid.md' },
                  {
                    text: 'FormGridWrap',
                    link: '/components/form/FormGridWrap.md',
                  },
                  {
                    text: 'FormTranslatableField',
                    link: '/components/form/FormTranslatableField.md',
                  },
                  {
                    text: 'FormItemSwitch',
                    link: '/components/form/item/FormItemSwitch.md',
                  },
                ],
              },
              {
                text: 'Inputs',
                items: [
                  {
                    text: 'FormInputChannels',
                    link: '/components/form/input/FormInputChannels.md',
                  },
                  {
                    text: 'FormInputColor',
                    link: '/components/form/input/FormInputColor.md',
                  },
                  {
                    text: 'FormInputCombobox',
                    link: '/components/form/input/FormInputCombobox.md',
                  },
                  {
                    text: 'FormInputCountrySelect',
                    link: '/components/form/input/FormInputCountrySelect.md',
                  },
                  {
                    text: 'FormInputDate',
                    link: '/components/form/input/FormInputDate.md',
                  },
                  {
                    text: 'FormInputDescription',
                    link: '/components/form/input/FormInputDescription.md',
                  },
                  {
                    text: 'FormInputFont',
                    link: '/components/form/input/FormInputFont.md',
                  },
                  {
                    text: 'FormInputImage',
                    link: '/components/form/input/FormInputImage.md',
                  },
                  {
                    text: 'FormInputLanguageSelect',
                    link: '/components/form/input/FormInputLanguageSelect.md',
                  },
                  {
                    text: 'FormInputLanguages',
                    link: '/components/form/input/FormInputLanguages.md',
                  },
                  {
                    text: 'FormInputLocked',
                    link: '/components/form/input/FormInputLocked.md',
                  },
                  {
                    text: 'FormInputMarketSelect',
                    link: '/components/form/input/FormInputMarketSelect.md',
                  },
                  {
                    text: 'FormInputPickList',
                    link: '/components/form/input/FormInputPickList.md',
                  },
                  {
                    text: 'FormInputPixel',
                    link: '/components/form/input/FormInputPixel.md',
                  },
                  {
                    text: 'FormInputRadioCards',
                    link: '/components/form/input/FormInputRadioCards.md',
                  },
                  {
                    text: 'FormInputSelectSearch',
                    link: '/components/form/input/FormInputSelectSearch.md',
                  },
                  {
                    text: 'FormInputTagsSearch',
                    link: '/components/form/input/FormInputTagsSearch.md',
                  },
                ],
              },
            ],
          },
          {
            text: 'List bulk actions',
            collapsed: true,
            items: [
              {
                text: 'ListBulkBar',
                link: '/components/list/bulk/ListBulkBar.md',
              },
              {
                text: 'ListBulkActionSheet',
                link: '/components/list/bulk/ListBulkActionSheet.md',
              },
              {
                text: 'ListBulkActionConfirm',
                link: '/components/list/bulk/ListBulkActionConfirm.md',
              },
            ],
          },
          {
            text: 'List filters',
            collapsed: true,
            items: [
              {
                text: 'ListFilterBar',
                link: '/components/list/filter/ListFilterBar.md',
              },
              {
                text: 'ListFilterPinned',
                link: '/components/list/filter/ListFilterPinned.md',
              },
              {
                text: 'ListFilterSheet',
                link: '/components/list/filter/ListFilterSheet.md',
              },
              {
                text: 'ListFilterValues',
                link: '/components/list/filter/ListFilterValues.md',
              },
              {
                text: 'ListFilterMultiSelect',
                link: '/components/list/filter/ListFilterMultiSelect.md',
              },
              {
                text: 'ListFilterDateRange',
                link: '/components/list/filter/ListFilterDateRange.md',
              },
              {
                text: 'ListFilterChips',
                link: '/components/list/filter/ListFilterChips.md',
              },
            ],
          },
          {
            text: 'Tables',
            collapsed: true,
            items: [
              { text: 'TableView', link: '/components/table/TableView.md' },
              {
                text: 'TableColumnToggle',
                link: '/components/table/TableColumnToggle.md',
              },
              {
                text: 'TablePagination',
                link: '/components/table/TablePagination.md',
              },
              {
                text: 'TableHeaderSort',
                link: '/components/table/header/TableHeaderSort.md',
              },
              {
                text: 'Cells',
                items: [
                  {
                    text: 'TableCellActions',
                    link: '/components/table/cell/TableCellActions.md',
                  },
                  {
                    text: 'TableCellAssetThumbnail',
                    link: '/components/table/cell/TableCellAssetThumbnail.md',
                  },
                  {
                    text: 'TableCellBoolean',
                    link: '/components/table/cell/TableCellBoolean.md',
                  },
                  {
                    text: 'TableCellChannels',
                    link: '/components/table/cell/TableCellChannels.md',
                  },
                  {
                    text: 'TableCellCurrency',
                    link: '/components/table/cell/TableCellCurrency.md',
                  },
                  {
                    text: 'TableCellDelete',
                    link: '/components/table/cell/TableCellDelete.md',
                  },
                  {
                    text: 'TableCellEdit',
                    link: '/components/table/cell/TableCellEdit.md',
                  },
                  {
                    text: 'TableCellEditable',
                    link: '/components/table/cell/TableCellEditable.md',
                  },
                  {
                    text: 'TableCellFlag',
                    link: '/components/table/cell/TableCellFlag.md',
                  },
                  {
                    text: 'TableCellLongText',
                    link: '/components/table/cell/TableCellLongText.md',
                  },
                  {
                    text: 'TableCellProduct',
                    link: '/components/table/cell/TableCellProduct.md',
                  },
                  {
                    text: 'TableCellStatus',
                    link: '/components/table/cell/TableCellStatus.md',
                  },
                  {
                    text: 'TableCellSwitch',
                    link: '/components/table/cell/TableCellSwitch.md',
                  },
                  {
                    text: 'TableCellTags',
                    link: '/components/table/cell/TableCellTags.md',
                  },
                  {
                    text: 'TableCellTooltip',
                    link: '/components/table/cell/TableCellTooltip.md',
                  },
                ],
              },
            ],
          },
          {
            text: 'Selector',
            collapsed: true,
            items: [
              {
                text: 'Selector',
                link: '/components/selector/Selector.md',
              },
              {
                text: 'SelectorHeader',
                link: '/components/selector/SelectorHeader.md',
              },
              {
                text: 'SelectorLinkingWord',
                link: '/components/selector/SelectorLinkingWord.md',
              },
              {
                text: 'SelectorPanel',
                link: '/components/selector/SelectorPanel.md',
              },
              {
                text: 'SelectorQuickAdd',
                link: '/components/selector/SelectorQuickAdd.md',
              },
              {
                text: 'SelectorSelection',
                link: '/components/selector/SelectorSelection.md',
              },
              {
                text: 'SelectorTag',
                link: '/components/selector/SelectorTag.md',
              },
              {
                text: 'SelectorTagLink',
                link: '/components/selector/SelectorTagLink.md',
              },
              {
                text: 'SelectorTags',
                link: '/components/selector/SelectorTags.md',
              },
            ],
          },
          {
            text: 'Content',
            collapsed: true,
            items: [
              {
                text: 'ContentActionBar',
                link: '/components/content/ContentActionBar.md',
              },
              {
                text: 'ContentAddressDisplay',
                link: '/components/content/ContentAddressDisplay.md',
              },
              {
                text: 'ContentAddressForm',
                link: '/components/content/ContentAddressForm.md',
              },
              {
                text: 'ContentChangelog',
                link: '/components/content/ContentChangelog.md',
              },
              {
                text: 'ContentDataList',
                link: '/components/content/ContentDataList.md',
              },
              {
                text: 'ContentHeader',
                link: '/components/content/ContentHeader.md',
              },
              {
                text: 'ContentHeading',
                link: '/components/content/ContentHeading.md',
              },
              {
                text: 'ContentPriceSummary',
                link: '/components/content/ContentPriceSummary.md',
              },
              {
                text: 'ContentSection',
                link: '/components/content/ContentSection.md',
              },
              {
                text: 'ContentSwitch',
                link: '/components/content/ContentSwitch.md',
              },
              {
                text: 'ContentTitleBlock',
                link: '/components/content/ContentTitleBlock.md',
              },
              {
                text: 'Card',
                items: [
                  {
                    text: 'ContentCard',
                    link: '/components/content/ContentCard.md',
                  },
                  {
                    text: 'ContentCardHeader',
                    link: '/components/content/ContentCardHeader.md',
                  },
                  {
                    text: 'ContentCardLinked',
                    link: '/components/content/ContentCardLinked.md',
                  },
                ],
              },
              {
                text: 'Text',
                items: [
                  {
                    text: 'ContentTextCopy',
                    link: '/components/content/text/ContentTextCopy.md',
                  },
                  {
                    text: 'ContentTextTooltip',
                    link: '/components/content/text/ContentTextTooltip.md',
                  },
                ],
              },
              {
                text: 'Edit',
                items: [
                  {
                    text: 'ContentEditWrap',
                    link: '/components/content/edit/ContentEditWrap.md',
                  },
                  {
                    text: 'ContentEditMain',
                    link: '/components/content/edit/ContentEditMain.md',
                  },
                  {
                    text: 'ContentEditMainContent',
                    link: '/components/content/edit/ContentEditMainContent.md',
                  },
                  {
                    text: 'ContentEditCard',
                    link: '/components/content/edit/ContentEditCard.md',
                  },
                  {
                    text: 'ContentEditTabs',
                    link: '/components/content/edit/ContentEditTabs.md',
                  },
                  {
                    text: 'ContentEditSubPage',
                    link: '/components/content/edit/ContentEditSubPage.md',
                  },
                  {
                    text: 'ContentEditSummary',
                    link: '/components/content/edit/ContentEditSummary.md',
                  },
                  {
                    text: 'ContentEditAddressPanel',
                    link: '/components/content/edit/ContentEditAddressPanel.md',
                  },
                  {
                    text: 'ContentEditCustomerPanel',
                    link: '/components/content/edit/ContentEditCustomerPanel.md',
                  },
                  {
                    text: 'ContentEditHasChanges',
                    link: '/components/content/edit/ContentEditHasChanges.md',
                  },
                ],
              },
            ],
          },
          {
            text: 'Layout',
            collapsed: true,
            items: [
              {
                text: 'LayoutHeader',
                link: '/components/layout/LayoutHeader.md',
              },
              {
                text: 'LayoutBackgroundJobs',
                link: '/components/layout/LayoutBackgroundJobs.md',
              },
              {
                text: 'LayoutSidebar',
                link: '/components/layout/sidebar/LayoutSidebar.md',
              },
              {
                text: 'LayoutSidebarUser',
                link: '/components/layout/sidebar/LayoutSidebarUser.md',
              },
              {
                text: 'LayoutSidebarNav',
                link: '/components/layout/sidebar/LayoutSidebarNav.md',
              },
              {
                text: 'LayoutSidebarNavItem',
                link: '/components/layout/sidebar/LayoutSidebarNavItem.md',
              },
            ],
          },
          {
            text: 'Auth',
            collapsed: true,
            items: [{ text: 'AuthForm', link: '/components/auth/AuthForm.md' }],
          },
          {
            text: 'Channel',
            collapsed: true,
            items: [
              {
                text: 'Markets',
                items: [
                  {
                    text: 'ChannelAddMarketDialog',
                    link: '/components/channel/ChannelAddMarketDialog.md',
                  },
                  {
                    text: 'ChannelAdditionalLanguages',
                    link: '/components/channel/ChannelAdditionalLanguages.md',
                  },
                  {
                    text: 'ChannelAdditionalMarkets',
                    link: '/components/channel/ChannelAdditionalMarkets.md',
                  },
                  {
                    text: 'ChannelDefaultMarket',
                    link: '/components/channel/ChannelDefaultMarket.md',
                  },
                ],
              },
              {
                text: 'Mail',
                items: [
                  {
                    text: 'ChannelMailsTab',
                    link: '/components/channel/ChannelMailsTab.md',
                  },
                  {
                    text: 'ChannelMailGeneralTab',
                    link: '/components/channel/ChannelMailGeneralTab.md',
                  },
                  {
                    text: 'ChannelMailContentTab',
                    link: '/components/channel/ChannelMailContentTab.md',
                  },
                  {
                    text: 'ChannelMailLayoutTab',
                    link: '/components/channel/ChannelMailLayoutTab.md',
                  },
                  {
                    text: 'ChannelMailContentRow',
                    link: '/components/channel/ChannelMailContentRow.md',
                  },
                  {
                    text: 'ChannelMailConfigSheet',
                    link: '/components/channel/ChannelMailConfigSheet.md',
                  },
                ],
              },
              {
                text: 'Payments',
                items: [
                  {
                    text: 'ChannelPaymentsTab',
                    link: '/components/channel/ChannelPaymentsTab.md',
                  },
                  {
                    text: 'ChannelPaymentRow',
                    link: '/components/channel/ChannelPaymentRow.md',
                  },
                ],
              },
              {
                text: 'Storefront',
                items: [
                  {
                    text: 'ChannelStorefrontSettings',
                    link: '/components/channel/ChannelStorefrontSettings.md',
                  },
                  {
                    text: 'ChannelSchemaApplyDialog',
                    link: '/components/channel/ChannelSchemaApplyDialog.md',
                  },
                  {
                    text: 'ChannelSchemaEditorSheet',
                    link: '/components/channel/ChannelSchemaEditorSheet.md',
                  },
                ],
              },
            ],
          },
          {
            text: 'Company',
            collapsed: true,
            items: [
              {
                text: 'CompanyBuyerPanel',
                link: '/components/company/CompanyBuyerPanel.md',
              },
              {
                text: 'CompanyPriceListEditor',
                link: '/components/company/CompanyPriceListEditor.md',
              },
              {
                text: 'CompanyPriceListAddDialog',
                link: '/components/company/CompanyPriceListAddDialog.md',
              },
              {
                text: 'CompanySalesOrganizationCard',
                link: '/components/company/CompanySalesOrganizationCard.md',
              },
              {
                text: 'CompanyBulkDistrict',
                link: '/components/company/CompanyBulkDistrict.md',
              },
              {
                text: 'CompanyQuickAdd',
                link: '/components/company/CompanyQuickAdd.md',
              },
            ],
          },
          {
            text: 'Sales organisation',
            collapsed: true,
            items: [
              {
                text: 'SalesOrganizationTypeBadge',
                link: '/components/sales-organization/SalesOrganizationTypeBadge.md',
              },
              {
                text: 'SalesOrganizationDialogDelete',
                link: '/components/sales-organization/SalesOrganizationDialogDelete.md',
              },
              {
                text: 'SalesOrganizationDialogDeactivate',
                link: '/components/sales-organization/SalesOrganizationDialogDeactivate.md',
              },
              {
                text: 'SalesOrganizationDialogInternalGrant',
                link: '/components/sales-organization/SalesOrganizationDialogInternalGrant.md',
              },
              {
                text: 'SalesOrganizationRepDialogAdd',
                link: '/components/sales-organization/SalesOrganizationRepDialogAdd.md',
              },
              {
                text: 'SalesOrganizationRepDialogInvite',
                link: '/components/sales-organization/SalesOrganizationRepDialogInvite.md',
              },
              {
                text: 'SalesOrganizationRepDialogRemove',
                link: '/components/sales-organization/SalesOrganizationRepDialogRemove.md',
              },
              {
                text: 'SalesOrganizationRepEdit',
                link: '/components/sales-organization/SalesOrganizationRepEdit.md',
              },
              {
                text: 'SalesOrganizationRepDistricts',
                link: '/components/sales-organization/SalesOrganizationRepDistricts.md',
              },
              {
                text: 'SalesOrganizationRepCompanies',
                link: '/components/sales-organization/SalesOrganizationRepCompanies.md',
              },
              {
                text: 'SalesOrganizationRepReach',
                link: '/components/sales-organization/SalesOrganizationRepReach.md',
              },
              {
                text: 'SalesOrganizationGrants',
                link: '/components/sales-organization/SalesOrganizationGrants.md',
              },
              {
                text: 'SalesOrganizationReach',
                link: '/components/sales-organization/SalesOrganizationReach.md',
              },
            ],
          },
          {
            text: 'District',
            collapsed: true,
            items: [
              {
                text: 'DistrictCompanies',
                link: '/components/district/DistrictCompanies.md',
              },
              {
                text: 'DistrictDeleteDialog',
                link: '/components/district/DistrictDeleteDialog.md',
              },
            ],
          },
          {
            text: 'Price list',
            collapsed: true,
            items: [
              {
                text: 'PriceListEditor',
                link: '/components/price-list/PriceListEditor.md',
              },
              {
                text: 'PriceListRulesWrapper',
                link: '/components/price-list/PriceListRulesWrapper.md',
              },
              {
                text: 'PriceListRules',
                link: '/components/price-list/PriceListRules.md',
              },
              {
                text: 'PriceListRule',
                link: '/components/price-list/PriceListRule.md',
              },
              {
                text: 'PriceListVolumePricingPanel',
                link: '/components/price-list/PriceListVolumePricingPanel.md',
              },
              {
                text: 'PriceListVolumePricingCell',
                link: '/components/price-list/PriceListVolumePricingCell.md',
              },
              {
                text: 'PriceListPriceModeCell',
                link: '/components/price-list/PriceListPriceModeCell.md',
              },
            ],
          },
          {
            text: 'Orchestrator',
            collapsed: true,
            items: [
              {
                text: 'OrchestratorExecutionErrorDetails',
                link: '/components/orchestrator/OrchestratorExecutionErrorDetails.md',
              },
              {
                text: 'OrchestratorLiveConsole',
                link: '/components/orchestrator/OrchestratorLiveConsole.md',
              },
            ],
          },
          {
            text: 'Dashboard',
            collapsed: true,
            items: [
              {
                text: 'DashboardBoard',
                link: '/components/dashboard/DashboardBoard.md',
              },
              {
                text: 'DashboardAddWidgetPanel',
                link: '/components/dashboard/DashboardAddWidgetPanel.md',
              },
              {
                text: 'DashboardFilterBar',
                link: '/components/dashboard/DashboardFilterBar.md',
              },
              {
                text: 'DashboardPeriodBar',
                link: '/components/dashboard/DashboardPeriodBar.md',
              },
              {
                text: 'DashboardWidget',
                link: '/components/dashboard/DashboardWidget.md',
              },
              {
                text: 'DashboardWidgetRemove',
                link: '/components/dashboard/DashboardWidgetRemove.md',
              },
              {
                text: 'DashboardToggle',
                link: '/components/dashboard/DashboardToggle.md',
              },
              {
                text: 'DashboardChart',
                link: '/components/dashboard/DashboardChart.md',
              },
              {
                text: 'DashboardWidgetSettings',
                link: '/components/dashboard/DashboardWidgetSettings.md',
              },
              {
                text: 'DashboardWidgetQuickAccess',
                link: '/components/dashboard/DashboardWidgetQuickAccess.md',
              },
              {
                text: 'DashboardWidgetQuickAccessPicker',
                link: '/components/dashboard/DashboardWidgetQuickAccessPicker.md',
              },
              {
                text: 'DashboardWidgetCompanyOrders',
                link: '/components/dashboard/DashboardWidgetCompanyOrders.md',
              },
              {
                text: 'DashboardWidgetCompanySales',
                link: '/components/dashboard/DashboardWidgetCompanySales.md',
              },
              {
                text: 'DashboardSalesInfo',
                link: '/components/dashboard/DashboardSalesInfo.md',
              },
              {
                text: 'DashboardWidgetNeedsAttention',
                link: '/components/dashboard/DashboardWidgetNeedsAttention.md',
              },
              {
                text: 'DashboardWidgetAttentionTile',
                link: '/components/dashboard/DashboardWidgetAttentionTile.md',
              },
              {
                text: 'DashboardAttentionCard',
                link: '/components/dashboard/DashboardAttentionCard.md',
              },
              {
                text: 'DashboardWidgetQuotationRequests',
                link: '/components/dashboard/DashboardWidgetQuotationRequests.md',
              },
              {
                text: 'DashboardWidgetExpiringQuotations',
                link: '/components/dashboard/DashboardWidgetExpiringQuotations.md',
              },
              {
                text: 'DashboardWidgetFailedRuns',
                link: '/components/dashboard/DashboardWidgetFailedRuns.md',
              },
              {
                text: 'DashboardWidgetRecentQuotations',
                link: '/components/dashboard/DashboardWidgetRecentQuotations.md',
              },
              {
                text: 'DashboardQueue',
                link: '/components/dashboard/DashboardQueue.md',
              },
              {
                text: 'DashboardQueueRow',
                link: '/components/dashboard/DashboardQueueRow.md',
              },
              {
                text: 'DashboardWidgetRecentAssets',
                link: '/components/dashboard/DashboardWidgetRecentAssets.md',
              },
              {
                text: 'DashboardWidgetQuotationStatus',
                link: '/components/dashboard/DashboardWidgetQuotationStatus.md',
              },
            ],
          },
          {
            text: 'Order',
            collapsed: true,
            items: [
              { text: 'OrderRow', link: '/components/order/OrderRow.md' },
              {
                text: 'OrderLookup',
                link: '/components/order/OrderLookup.md',
              },
            ],
          },
          {
            text: 'Quotation',
            collapsed: true,
            items: [
              {
                text: 'QuotationDialogStatusTransition',
                link: '/components/quotation/QuotationDialogStatusTransition.md',
              },
              {
                text: 'QuotationCustomerDisplay',
                link: '/components/quotation/QuotationCustomerDisplay.md',
              },
              {
                text: 'QuotationRequestDetails',
                link: '/components/quotation/QuotationRequestDetails.md',
              },
              {
                text: 'QuotationOrderDetailsFields',
                link: '/components/quotation/QuotationOrderDetailsFields.md',
              },
              {
                text: 'QuotationOrderDetailsCard',
                link: '/components/quotation/QuotationOrderDetailsCard.md',
              },
              {
                text: 'QuotationWorkflowInfo',
                link: '/components/quotation/QuotationWorkflowInfo.md',
              },
              {
                text: 'QuotationVersionSelect',
                link: '/components/quotation/QuotationVersionSelect.md',
              },
              {
                text: 'QuotationReplacedNotice',
                link: '/components/quotation/QuotationReplacedNotice.md',
              },
              {
                text: 'QuotationCommunications',
                link: '/components/quotation/QuotationCommunications.md',
              },
              {
                text: 'QuotationMessageThread',
                link: '/components/quotation/QuotationMessageThread.md',
              },
              {
                text: 'QuotationMessageCompose',
                link: '/components/quotation/QuotationMessageCompose.md',
              },
            ],
          },
          {
            text: 'Global',
            collapsed: true,
            items: [
              { text: 'Error404', link: '/components/Error404.md' },
              { text: 'Error500', link: '/components/Error500.md' },
              { text: 'Feedback', link: '/components/Feedback.md' },
              { text: 'FlagIcon', link: '/components/FlagIcon.md' },
              { text: 'JsonCodeEditor', link: '/components/JsonCodeEditor.md' },
              { text: 'PaginationBar', link: '/components/PaginationBar.md' },
              {
                text: 'SchemaFormField',
                link: '/components/SchemaFormField.md',
              },
              { text: 'SchemaRenderer', link: '/components/SchemaRenderer.md' },
              { text: 'StatusBadge', link: '/components/StatusBadge.md' },
              { text: 'Tag', link: '/components/Tag.md' },
            ],
          },
        ],
      },
      {
        text: 'Stores',
        items: [
          { text: 'useAccountStore', link: '/stores/account.md' },
          { text: 'useBreadcrumbsStore', link: '/stores/breadcrumbs.md' },
          { text: 'useProductsStore', link: '/stores/products.md' },
          { text: 'useUserStore', link: '/stores/user.md' },
        ],
      },
      {
        text: 'Guides',
        items: [
          { text: 'Colors', link: '/guides/ui/colors' },
          { text: 'Feedback system', link: '/guides/ui/feedback-system' },
          { text: 'Testing', link: '/guides/testing' },
          { text: 'Forms', link: '/guides/forms' },
        ],
      },
    ],
    // footer: {
    //   message: '',
    //   copyright: '',
    // },
  },
});
