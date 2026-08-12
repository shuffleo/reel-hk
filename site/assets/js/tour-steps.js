export const DUMMY_TOUR_STEPS = Object.freeze([
  {
    id: 'welcome-video-space',
    view: { representation: 'video', layout: '3d' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Start in Video Embedding',
      body: 'This tour demonstrates the explorer’s capabilities: switching spaces, focusing neighborhoods, and reading the Text Embedding BEAMS view.',
    },
  },
  {
    id: 'video-neighborhood',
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
      title: 'Read Video Embedding neighbors',
      body: 'A focused cluster shows how Video Embedding similarity connects nearby clips without leaving the scene.',
    },
  },
  {
    id: 'video-scatter-overview',
    view: { representation: 'video', layout: '2d-scatter' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Zoom out to the projection',
      body: 'The 2D scatter uses a separately reduced projection so larger neighborhood structure stays readable.',
    },
  },
  {
    id: 'cross-to-labels',
    view: { representation: 'label', layout: '3d' },
    focusIds: ['lbl3e2b0c578db1', 'lbl633dbd824de2', 'lbl94f2a4f6f3eb'],
    highlight: {
      mode: 'forced',
      threshold: 0.54,
      dimStrength: 0.7,
    },
    camera: {
      fit: 'focus',
      zoomPercentage: 130,
    },
    copy: {
      title: 'Cross into Text Embedding',
      body: 'Labels live in their own multilingual embedding space. Focusing a few keywords shows related text neighborhoods.',
    },
  },
  {
    id: 'beams-taxonomy',
    view: { representation: 'label', layout: 'beams' },
    focusIds: [
      'lbl3e2b0c578db1',
      'lbl94f2a4f6f3eb',
      'lbled0e10b0f7e5',
      'lble8e37e362181',
    ],
    highlight: {
      mode: 'forced',
      threshold: 0.5,
      dimStrength: 0.75,
    },
    camera: {
      fit: 'focus',
      zoomPercentage: 110,
    },
    copy: {
      title: 'Read with the BEAMS lens',
      body: 'BEAMS arranges every keyword into five side-by-side grids. This step focuses a Belief cluster so the taxonomy layout stays readable while neighborhoods stay visible.',
    },
  },
  {
    id: 'free-explore',
    view: { representation: 'label', layout: '2d-grid' },
    focusIds: [],
    camera: { fit: 'scene' },
    copy: {
      title: 'Your turn',
      body: 'Change space or layout, hover a node, and follow the relationships that interest you.',
    },
  },
]);
