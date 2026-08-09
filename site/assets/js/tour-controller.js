const TOUR_COMPLETED_KEY = 'tour.completed';
const TOUR_SKIPPED_KEY = 'tour.skipped';

function popoverForStep(step, isFirst, isLast) {
  return {
    title: step.copy.title,
    description: step.copy.body,
    side: 'top',
    align: 'start',
    showProgress: true,
    showButtons: ['previous', 'next', 'close'],
    disableButtons: [
      ...(isFirst ? ['previous'] : []),
      ...(isLast ? ['next'] : []),
    ],
    popoverClass: 'tour-tweakpane',
  };
}

export function createTourController({
  steps,
  driverFactory,
  sceneAdapter,
  storage = null,
}) {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error('tour requires at least one step');
  }
  if (!sceneAdapter?.applyStep) {
    throw new Error('tour scene adapter is required');
  }

  let driver = null;
  let currentIndex = 0;

  function persist(key) {
    try {
      storage?.setItem(key, 'true');
    } catch {
      // Storage can be unavailable without preventing a tour.
    }
  }

  async function applyStep(index) {
    if (index < 0 || index >= steps.length) return false;
    currentIndex = index;
    await sceneAdapter.applyStep(steps[index]);
    return true;
  }

  function makeDriverSteps() {
    return steps.map((step, index) => ({
      element: '#tour-anchor',
      popover: popoverForStep(
        step,
        index === 0,
        index === steps.length - 1,
      ),
      onNextClick: async () => {
        if (await applyStep(index + 1)) driver?.moveNext();
      },
      onPrevClick: async () => {
        if (await applyStep(index - 1)) driver?.movePrevious();
      },
      onCloseClick: () => {
        sceneAdapter.clearTourHighlight?.();
        persist(TOUR_SKIPPED_KEY);
        sceneAdapter.onTourEnd?.();
        driver?.destroy();
      },
    }));
  }

  return {
    async start() {
      if (typeof driverFactory !== 'function') {
        throw new Error('Driver.js factory is required');
      }
      driver = driverFactory({
        showProgress: true,
        allowClose: true,
        onPopoverRender: () => sceneAdapter.onTourPopoverRender?.(),
        steps: makeDriverSteps(),
      });
      await applyStep(0);
      driver.drive(0);
    },
    async next() {
      if (!await applyStep(currentIndex + 1)) return false;
      driver?.moveNext();
      return true;
    },
    async previous() {
      if (!await applyStep(currentIndex - 1)) return false;
      driver?.movePrevious();
      return true;
    },
    exit() {
      sceneAdapter.clearTourHighlight?.();
      persist(TOUR_SKIPPED_KEY);
      sceneAdapter.onTourEnd?.();
      driver?.destroy();
      driver = null;
    },
    complete() {
      sceneAdapter.clearTourHighlight?.();
      persist(TOUR_COMPLETED_KEY);
      sceneAdapter.onTourEnd?.();
      driver?.destroy();
      driver = null;
    },
    currentStep() {
      return steps[currentIndex];
    },
  };
}
