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
    nextBtnText: isLast ? 'Done' : 'Next',
    disableButtons: [
      ...(isFirst ? ['previous'] : []),
    ],
    popoverClass: 'tour-coach',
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
    // Driver.js 1.x only honors next/prev/close hooks on popover.*, not step root.
    return steps.map((step, index) => ({
      element: '#tour-anchor',
      popover: {
        ...popoverForStep(
          step,
          index === 0,
          index === steps.length - 1,
        ),
        onNextClick: async () => {
          if (index >= steps.length - 1) {
            finish('completed');
            return;
          }
          if (await applyStep(index + 1)) driver?.moveNext();
        },
        onPrevClick: async () => {
          if (await applyStep(index - 1)) driver?.movePrevious();
        },
        onCloseClick: () => {
          finish('skipped');
        },
      },
    }));
  }

  function finish(outcome) {
    sceneAdapter.clearTourHighlight?.();
    persist(outcome === 'completed' ? TOUR_COMPLETED_KEY : TOUR_SKIPPED_KEY);
    sceneAdapter.onTourEnd?.();
    driver?.destroy();
    driver = null;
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
      if (currentIndex >= steps.length - 1) {
        finish('completed');
        return true;
      }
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
      finish('skipped');
    },
    complete() {
      finish('completed');
    },
    currentStep() {
      return steps[currentIndex];
    },
  };
}
