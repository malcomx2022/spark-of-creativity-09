import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { registerStepUpPrompt, storeStepUp } from "@/lib/step-up";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

/**
 * Fenêtre de confirmation du mot de passe avant un remboursement ou un versement (document 15 §102).
 * Montée par les écrans financiers ; `withStepUp` l'ouvre quand l'API exige une confirmation récente.
 */
export function StepUpDialog() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const settle = (confirmed: boolean) => {
    resolver.current?.(confirmed);
    resolver.current = null;
    setOpen(false);
    setPassword("");
    setError(null);
  };

  useEffect(() => {
    const unregister = registerStepUpPrompt(
      () =>
        new Promise<boolean>((resolve) => {
          resolver.current?.(false);
          resolver.current = resolve;
          setOpen(true);
        }),
    );
    return () => {
      unregister();
      resolver.current?.(false);
      resolver.current = null;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await api.post<{ stepUpToken: string; expiresIn: number }>("/auth/reauth", { password });
      storeStepUp(res.stepUpToken, res.expiresIn);
      settle(true);
    } catch (e) {
      setError(errorMessage(e, "Confirmation impossible"));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !pending) settle(false); }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              Confirmez votre mot de passe
            </DialogTitle>
            <DialogDescription>
              Cette opération déplace de l'argent. Votre confirmation reste valable 5 minutes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="step-up-password">Mot de passe</Label>
            <PasswordInput
              id="step-up-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "step-up-error" : undefined}
              autoFocus
            />
            {error && <p id="step-up-error" role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => settle(false)} disabled={pending}>Annuler</Button>
            <Button type="submit" disabled={!password || pending}>{pending ? "Vérification…" : "Confirmer"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
