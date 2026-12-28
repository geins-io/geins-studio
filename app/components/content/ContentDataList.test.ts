import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import { DataItemDisplayType, type DataItem } from '#shared/types';
import { mountWithContext } from '../../../test/helpers';
import { ContentDataList } from '#components';

// The test app loads no locale files, so a message would render as its key.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en: { nr_of_entity: 'Total: {count}' }, sv: {} },
});

const mountRow = (item: Partial<DataItem>) =>
  mountWithContext(ContentDataList, {
    props: {
      dataList: [
        {
          label: 'Reaches',
          value: ['Acme', 'Nord'],
          displayValue: 'Acme, Nord',
          displayType: DataItemDisplayType.Array,
          entityKey: 'company',
          ...item,
        },
      ],
    },
    global: { plugins: [i18n] },
  });

describe('ContentDataList — array rows', () => {
  it('counts the values', async () => {
    const wrapper = await mountRow({});
    expect(wrapper.text()).toContain('Total: 2');
  });

  it('shows `count` when the values are only the first ones', async () => {
    const wrapper = await mountRow({ count: 312 });
    expect(wrapper.text()).toContain('Total: 312');
  });
});
