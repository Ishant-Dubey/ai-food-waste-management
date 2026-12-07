export const EASE_EDITORIAL = [0.22, 1, 0.36, 1];
export const EASE_GENTLE = [0.16, 1, 0.3, 1];
export const SPRING_PILL = { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 };

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.08,
};

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.36, ease: EASE_EDITORIAL },
};

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: (delayChildren = 0.06) => ({
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren,
    },
  }),
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.56, ease: EASE_EDITORIAL },
  },
};
