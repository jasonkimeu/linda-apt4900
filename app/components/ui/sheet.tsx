import { Dialog } from "radix-ui";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
} from "motion/react";
import { X } from "lucide-react";
import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { BREAKPOINTS, useMediaQuery } from "~/lib/use-media";

/** `--ease-out` from docs/DESIGN.md §4, as a cubic-bezier tuple for Motion. */
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

/**
 * Create/edit surface (docs/DESIGN.md §5).
 *
 * - Phone: iOS bottom sheet. Dragging the grabber or header down dismisses it;
 *   because it follows the finger it uses a physical spring (the documented
 *   §4 exception). Content scrolls normally and never starts a drag.
 * - Tablet and desktop: centred 540 px form sheet with a 180 ms fade and rise.
 *
 * Radix Dialog provides focus trapping, Escape, scroll locking and focus
 * restoration. Motion animates transform and opacity only.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const reduce = useReducedMotion();
  const isTablet = useMediaQuery(BREAKPOINTS.tablet);
  const drag = useDragControls();
  // The sheet is opened from controlled state, not a Radix Trigger, so Radix
  // has nothing to return focus to on close; remember the opener ourselves.
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const shownTitle = useRef(title);
  // The sheet's content can change while it stays open (for example from a
  // campaign to one of its learners): focus the new title so it is announced.
  useEffect(() => {
    if (open && shownTitle.current && shownTitle.current !== title)
      titleRef.current?.focus();
    shownTitle.current = open ? title : "";
  }, [open, title]);
  const startDrag = (e: PointerEvent) => {
    if (!isTablet) drag.start(e);
  };

  const motionProps = isTablet
    ? {
        initial: { opacity: 0, y: 16 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: 16 },
        transition: { duration: reduce ? 0 : 0.18, ease: EASE_OUT },
      }
    : {
        initial: { y: "100%" },
        animate: { y: 0 },
        // A quick tween out: the user has already decided to leave.
        exit: {
          y: "100%",
          transition: { duration: reduce ? 0 : 0.24, ease: EASE_OUT },
        },
        transition: reduce
          ? { duration: 0 }
          : { type: "spring" as const, duration: 0.45, bounce: 0.12 },
      };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-40 bg-black/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduce ? 0 : 0.18 }}
              />
            </Dialog.Overlay>
            {/* Positioning wrapper: Motion owns the panel's transform, so
                centring is done with flexbox rather than translate classes. */}
            <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center tablet:items-center tablet:p-6">
              <Dialog.Content
                asChild
                forceMount
                {...(description ? {} : { "aria-describedby": undefined })}
                onOpenAutoFocus={(e) => {
                  returnFocusTo.current =
                    document.activeElement instanceof HTMLElement
                      ? document.activeElement
                      : null;
                  // Start on the first empty field of a new record, not on Close.
                  const field = (e.currentTarget as HTMLElement).querySelector<
                    HTMLInputElement | HTMLTextAreaElement
                  >("input:not([type=checkbox]):not([type=radio]), textarea");
                  if (field && !field.value) {
                    e.preventDefault();
                    field.focus();
                  }
                }}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  const back = returnFocusTo.current;
                  if (back?.isConnected && !back.hasAttribute("disabled"))
                    back.focus();
                  else
                    document
                      .querySelector<HTMLElement>("#main h1, #main")
                      ?.focus();
                }}
              >
                <motion.div
                  {...motionProps}
                  drag={isTablet ? false : "y"}
                  dragListener={false}
                  dragControls={drag}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.6 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 120 || info.velocity.y > 600) {
                      onOpenChange(false);
                    }
                  }}
                  className="pointer-events-auto flex max-h-[92dvh] w-full flex-col rounded-t-sheet bg-bg pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-float)] focus:outline-none tablet:max-h-[85dvh] tablet:w-[540px] tablet:rounded-sheet tablet:pb-0"
                >
                  <div
                    onPointerDown={startDrag}
                    className="touch-none tablet:touch-auto"
                  >
                    <div
                      aria-hidden
                      className="mx-auto mt-2 h-1.5 w-9 rounded-full bg-line-strong/50 tablet:hidden"
                    />
                    <header className="flex items-start justify-between gap-4 px-5 pt-3 pb-2 tablet:pt-5">
                      <div className="space-y-1">
                        <Dialog.Title
                          ref={titleRef}
                          tabIndex={-1}
                          className="text-lg font-semibold text-ink outline-none"
                        >
                          {title}
                        </Dialog.Title>
                        {description && (
                          <Dialog.Description className="text-sm text-muted">
                            {description}
                          </Dialog.Description>
                        )}
                      </div>
                      <Dialog.Close
                        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface"
                        aria-label="Close"
                      >
                        <X className="size-5" aria-hidden />
                      </Dialog.Close>
                    </header>
                  </div>
                  <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">
                    {children}
                  </div>
                  {footer && (
                    <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 tablet:flex-row tablet:justify-end">
                      {footer}
                    </footer>
                  )}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
