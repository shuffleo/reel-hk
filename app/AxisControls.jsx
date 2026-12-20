import React, { useMemo } from 'react';
import { Select } from '@lenso/ui';
import { Check, ChevronsUpDown } from 'lucide-react';
import { axisFeature } from './axis-features';
import { useI18n } from './i18n';

export default function AxisControls({ axes, features, onChange }) {
  const { t } = useI18n();
  const options = useMemo(() => features.map((value) => ({
    value,
    ...axisFeature(value, t),
  })), [features, t]);
  if (!axes || !options.length) return null;
  return (
    <section className="axis-controls">
      <h3>{t('filter.axes')}</h3>
      {['x', 'y'].map((axis) => {
        const label = t('filter.' + axis);
        const other = axis === 'x' ? 'y' : 'x';
        const selected = options.find((option) => option.value === axes[axis]);
        return (
          <div className="axis-field" key={axis}>
            <span>{label}</span>
            <Select.Root
              value={axes[axis]}
              items={options}
              morphTrigger={false}
              fullWidth
              onValueChange={(value) => {
                if (!value || value === axes[axis]) return;
                onChange({
                  ...axes,
                  [axis]: value,
                  [other]: value === axes[other] ? axes[axis] : axes[other],
                });
              }}
            >
              <Select.Trigger aria-label={label} data-axis-trigger="">
                <Select.Value>{selected?.label}</Select.Value>
                <Select.Indicator>
                  <ChevronsUpDown size={15} />
                </Select.Indicator>
              </Select.Trigger>
              <Select.Content
                alignItemWithTrigger={false}
                sideOffset={8}
                data-axis-popup=""
              >
                <Select.List>
                  {['overall', 'regions', 'histogram'].map((group) => (
                    <Select.Group key={group}>
                      <Select.GroupLabel>
                        {t('filter.group.' + group)}
                      </Select.GroupLabel>
                      {options
                        .filter((option) => option.group === group)
                        .map((option) => (
                          <Select.Item
                            key={option.value}
                            value={option.value}
                            label={option.label}
                            aria-description={option.description}
                          >
                            <Select.ItemIndicator>
                              <Check size={14} />
                            </Select.ItemIndicator>
                            <div>
                              <Select.ItemText>{option.label}</Select.ItemText>
                              <p className="axis-description">
                                {option.description}
                              </p>
                            </div>
                          </Select.Item>
                        ))}
                    </Select.Group>
                  ))}
                </Select.List>
              </Select.Content>
            </Select.Root>
          </div>
        );
      })}
      <p className="axis-note">{t('filter.rankHelp')}</p>
    </section>
  );
}
