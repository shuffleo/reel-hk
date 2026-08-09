export const DUMMY_TOUR_STEPS = Object.freeze([
  {
    id: 'welcome',
    view: { representation: 'video', layout: '3d' },
    focusIds: [],
    copy: {
      title: 'Start with the video space',
      body: 'This tour introduces the visual language before handing control back to you.',
    },
  },
  {
    id: 'video-cluster',
    view: { representation: 'video', layout: '3d' },
    focusIds: ['gai0001', 'gai0002', 'gai0003'],
    highlight: {
      mode: 'forced',
      threshold: 0.54,
      dimStrength: 0.65,
    },
    camera: {
      fit: 'focus',
      zoomPercentage: 120,
      pan: { x: 0, y: 0 },
    },
    copy: {
      title: 'A small cluster',
      body: 'A few nearby videos become a starting point for reading the image space.',
    },
  },
  {
    id: 'video-scatter',
    view: { representation: 'video', layout: '2d-scatter' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Spread the projection',
      body: 'The separately reduced two-dimensional projection makes the larger neighbourhood structure visible.',
    },
  },
  {
    id: 'label-space',
    view: { representation: 'label', layout: '3d' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Read the labels',
      body: 'The Label space is a separate multilingual text embedding space.',
    },
  },
  {
    id: 'beams-taxonomy',
    view: { representation: 'label', layout: 'beams' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'The BEAMS lens',
      body: 'BEAMS groups labels into five curatorial domains: Belief, Everyday life, Arts, Memories, and Subjective experience.',
    },
  },
  {
    id: 'free-explore',
    view: { representation: 'label', layout: '2d-grid' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Your turn',
      body: 'Change the controls, hover a node, and follow the relationships that interest you.',
    },
  },
]);
