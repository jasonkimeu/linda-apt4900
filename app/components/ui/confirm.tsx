import { AlertDialog } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Button } from "./button";

/**
 * An action behind a confirmation (destructive by default) (docs/DESIGN.md §5): an iOS
 * action sheet on phones (bottom card, destructive choice first, Cancel
 * below) and a centred alert on tablets and desktops. Radix AlertDialog
 * traps focus, starts on Cancel and returns focus to the trigger.
 */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  cancelLabel = "Cancel",
  disabled,
  className,
  tone = "destructive",
  loading,
}: {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<unknown>;
  disabled?: boolean;
  className?: string;
  /** "primary" and "secondary": a consequential, not destructive, action. */
  tone?: "destructive" | "primary" | "secondary";
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        <Button
          variant={tone === "destructive" ? "ghost" : tone}
          disabled={disabled}
          loading={loading}
          className={
            tone === "destructive"
              ? `text-red hover:bg-red-tint ${className ?? ""}`
              : className
          }
        >
          {children}
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[60] bg-black/30 motion-safe:animate-[fade-in_180ms_ease-out]" />
        <div className="pointer-events-none fixed inset-0 z-[70] flex items-end justify-center p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] tablet:items-center tablet:p-6">
          <AlertDialog.Content className="pointer-events-auto w-full max-w-sm space-y-2 focus:outline-none motion-safe:animate-[rise-in_220ms_cubic-bezier(0.23,1,0.32,1)]">
            <div className="rounded-sheet bg-bg p-5 text-center shadow-[var(--shadow-float)]">
              <AlertDialog.Title className="text-[1.0625rem] font-semibold text-ink">
                {title}
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-1 text-sm text-pretty text-ink-2">
                {description}
              </AlertDialog.Description>
              {/* Phone: destructive on top, as an iOS action sheet. Tablet:
                  Cancel on the left. Cancel comes first in tab order. */}
              <div className="mt-5 flex flex-col-reverse gap-2 tablet:flex-row">
                <AlertDialog.Cancel asChild>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full tablet:flex-1"
                  >
                    {cancelLabel}
                  </Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    variant={tone === "destructive" ? "destructive" : "primary"}
                    size="lg"
                    className="w-full tablet:flex-1"
                    onClick={() => void onConfirm()}
                  >
                    {confirmLabel}
                  </Button>
                </AlertDialog.Action>
              </div>
            </div>
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
