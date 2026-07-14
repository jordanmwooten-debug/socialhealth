// Shows a one-time confirmation before the very first request to any Gemini-backed
// AI endpoint (caption classification, caption analysis, strategy generation, report
// summarization), clearly telling users that caption text and aggregated performance
// numbers -- never raw personal data -- will be sent to an external AI service.
// Acknowledgement is remembered in localStorage so it only appears once per browser.
import { createContext, useCallback, useContext, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { hasAcknowledgedAiConsent, setAiConsentAcknowledged } from "./settings";

interface AiConsentContextValue {
  /** Resolves true once the user has acknowledged (immediately, if already acknowledged before). */
  requestAiConsent: () => Promise<boolean>;
}

const AiConsentContext = createContext<AiConsentContextValue | null>(null);

export function AiConsentProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const requestAiConsent = useCallback((): Promise<boolean> => {
    if (hasAcknowledgedAiConsent()) return Promise.resolve(true);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  function handleDecision(accepted: boolean) {
    setOpen(false);
    if (accepted) setAiConsentAcknowledged();
    resolverRef.current?.(accepted);
    resolverRef.current = null;
  }

  return (
    <AiConsentContext.Provider value={{ requestAiConsent }}>
      {children}
      <AlertDialog open={open} onOpenChange={(next) => !next && handleDecision(false)}>
        <AlertDialogContent data-testid="dialog-ai-consent">
          <AlertDialogHeader>
            <AlertDialogTitle>This will send data to Google Gemini</AlertDialogTitle>
            <AlertDialogDescription>
              This action sends captions and aggregated performance numbers from your dataset to Google's
              Gemini AI service to generate the result. No raw file uploads or personally identifying
              information are sent -- only the caption text and summary metrics needed for this request. You
              won't see this notice again on this device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleDecision(false)} data-testid="button-ai-consent-cancel">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => handleDecision(true)} data-testid="button-ai-consent-continue">
              Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AiConsentContext.Provider>
  );
}

export function useAiConsent(): AiConsentContextValue {
  const ctx = useContext(AiConsentContext);
  if (!ctx) throw new Error("useAiConsent must be used within an AiConsentProvider");
  return ctx;
}
