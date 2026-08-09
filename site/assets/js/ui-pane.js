import { Pane } from 'https://cdn.jsdelivr.net/npm/tweakpane@4.0.5/dist/tweakpane.min.js';

import {
  DISPLAY_CONTROL_RANGES,
  selectedValuesFromFlags,
} from './ui-pane-utils.js';

function optionsWithSelection(options, selectedValues) {
  const selected = new Set(selectedValues);
  return options.map((option) => {
    const normalized = typeof option === 'string'
      ? { value: option, label: option }
      : option;
    return {
      ...normalized,
      selected: selected.has(normalized.value),
    };
  });
}

function addFlagBindings(folder, options, selectedValues, onChange) {
  const state = Object.fromEntries(
    options.map((option) => [option.value, option.selected]),
  );
  options.forEach((option) => {
    folder
      .addBinding(state, option.value, { label: option.label })
      .on('change', () => onChange(selectedValuesFromFlags(state)));
  });
}

function addGroupedFlagBindings(folder, options, selectedValues, onChange) {
  const grouped = new Map();
  options.forEach((option) => {
    const group = option.group || 'All';
    if (!grouped.has(group)) grouped.set(group, []);
    grouped.get(group).push(option);
  });

  grouped.forEach((groupOptions, groupName) => {
    const groupFolder = grouped.size > 1
      ? folder.addFolder({ title: groupName, expanded: false })
      : folder;
    addFlagBindings(groupFolder, groupOptions, selectedValues, onChange);
  });
}

function addReadOnlyBinding(folder, params, key, label) {
  return folder.addBinding(params, key, {
    label,
    readonly: true,
  });
}

export function createUiPanes({
  sidebarHost,
  navigationHost,
  params,
  options,
  callbacks = {},
}) {
  let sidebarPane = null;
  let navigationPane = null;

  const noop = () => {};
  const handler = (name) => callbacks[name] || noop;

  function buildSidebar() {
    sidebarPane = new Pane({
      container: sidebarHost,
      title: 'Explore',
      expanded: true,
    });
    sidebarHost.dataset.uiReady = 'true';

    const filtersFolder = sidebarPane.addFolder({
      title: 'Filters',
      expanded: true,
    });
    const filterOptions = options.filters;
    addGroupedFlagBindings(
      filtersFolder.addFolder({ title: 'Category', expanded: false }),
      optionsWithSelection(filterOptions.category, params.filters.category),
      params.filters.category,
      (values) => handler('filterChange')('category', values),
    );
    if (options.representation === 'video') {
      addGroupedFlagBindings(
        filtersFolder.addFolder({ title: 'Label', expanded: false }),
        optionsWithSelection(filterOptions.label, params.filters.label),
        params.filters.label,
        (values) => handler('filterChange')('label', values),
      );
      addGroupedFlagBindings(
        filtersFolder.addFolder({ title: 'Source', expanded: false }),
        optionsWithSelection(filterOptions.source, params.filters.source),
        params.filters.source,
        (values) => handler('filterChange')('source', values),
      );
    }
    filtersFolder.addButton({ title: 'Show All' }).on('click', handler('clearFilters'));

    const statsFolder = sidebarPane.addFolder({
      title: 'Stats',
      expanded: false,
    });
    addReadOnlyBinding(statsFolder, params.stats, 'total', 'Total');
    addReadOnlyBinding(statsFolder, params.stats, 'visible', 'Visible');

    const displayFolder = sidebarPane.addFolder({
      title: 'Display',
      expanded: true,
    });
    displayFolder
      .addBinding(params, 'crosshair', { label: 'Crosshair' })
      .on('change', ({ value }) => handler('crosshairChange')(value));

    if (options.representation === 'label') {
      displayFolder
        .addBinding(params, 'labelTextSize', {
          label: 'Label size',
          ...DISPLAY_CONTROL_RANGES.labelTextSize,
        })
        .on('change', ({ value }) => handler('labelTextSize')(value));
    }
    if (options.layout === '2d-grid' || options.layout === 'beams') {
      displayFolder
        .addBinding(params, 'gridGap', {
          label: 'Grid gap',
          ...DISPLAY_CONTROL_RANGES.gridGap,
        })
        .on('change', ({ value }) => handler('gridGap')(value));
    }
    if (options.layout === '2d-grid') {
      displayFolder
        .addBinding(params, 'gridColumns', {
          label: 'Items per row',
          min: 1,
          max: 100,
          step: 1,
        })
        .on('change', ({ value }) => handler('gridColumns')(value));
    }
    if (options.layout === '2d-scatter') {
      displayFolder
        .addBinding(params, 'scatterScale', {
          label: 'Scatter spread',
          ...DISPLAY_CONTROL_RANGES.scatterScale,
        })
        .on('change', ({ value }) => handler('scatterScale')(value));
    }
    if (options.hasSimilarityEdges) {
      const similarityFolder = displayFolder.addFolder({
        title: 'Related nodes',
        expanded: false,
      });
      similarityFolder
        .addBinding(params, 'similarityThreshold', {
          label: 'Threshold',
          min: 0.25,
          max: 0.85,
          step: 0.01,
        })
        .on('change', ({ value }) => handler('similarityThreshold')(value));
      similarityFolder
        .addBinding(params, 'similarityDim', {
          label: 'Dim strength',
          min: 0,
          max: 1,
          step: 0.05,
        })
        .on('change', ({ value }) => handler('similarityDim')(value));
    }
  }

  function buildNavigation() {
    navigationPane = new Pane({
      container: navigationHost,
      title: 'Navigate',
      expanded: true,
    });
    navigationHost.dataset.uiReady = 'true';

    navigationPane
      .addBinding(params, 'zoomPercentage', {
        label: 'Zoom %',
        min: 10,
        max: 400,
        step: 1,
      })
      .on('change', ({ value }) => handler('zoomChange')(value));
    navigationPane
      .addBinding(params, 'panStep', {
        label: 'Pan step',
        min: 0,
        max: 500,
        step: 1,
      })
      .on('change', ({ value }) => handler('panStepChange')(value));
    navigationPane.addButton({ title: 'Zoom out' }).on('click', handler('zoomOut'));
    navigationPane.addButton({ title: 'Zoom in' }).on('click', handler('zoomIn'));
    navigationPane.addButton({ title: 'Pan up' }).on('click', () => handler('pan')('up'));
    navigationPane.addButton({ title: 'Pan down' }).on('click', () => handler('pan')('down'));
    navigationPane.addButton({ title: 'Pan left' }).on('click', () => handler('pan')('left'));
    navigationPane.addButton({ title: 'Pan right' }).on('click', () => handler('pan')('right'));
    navigationPane.addButton({ title: 'Fit / Reset' }).on('click', handler('fit'));
  }

  function refresh() {
    sidebarPane?.dispose();
    navigationPane?.dispose();
    sidebarHost.replaceChildren();
    navigationHost.replaceChildren();
    buildSidebar();
    buildNavigation();
  }

  function refreshValues() {
    sidebarPane?.refresh();
    navigationPane?.refresh();
  }

  refresh();

  return {
    refresh,
    refreshValues,
    dispose() {
      sidebarPane?.dispose();
      navigationPane?.dispose();
      sidebarHost.replaceChildren();
      navigationHost.replaceChildren();
    },
  };
}
