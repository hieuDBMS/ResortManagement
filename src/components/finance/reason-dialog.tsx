"use client";

import type { FormState } from "@/app/(manager)/finance/actions";
import { errorProps, Field, FormMessage } from "@/components/finance/fields";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

/**
 * Asks for a reason before cancelling ("xóa") or rejecting a record. The
 * record is kept with the reason; it no longer counts in any total.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  id,
  action,
  title,
  description,
  confirmLabel,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string;
  action: (formData: FormData) => Promise<FormState>;
  title: string;
  description: string;
  confirmLabel: string;
  onDone?: (state: FormState) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* A new form per record, so a reason typed for one never carries over. */}
        <ReasonForm
          key={id}
          id={id}
          action={action}
          confirmLabel={confirmLabel}
          onCancel={() => onOpenChange(false)}
          onDone={(state) => {
            onOpenChange(false);
            onDone?.(state);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ReasonForm({
  id,
  action,
  confirmLabel,
  onCancel,
  onDone,
}: {
  id: string;
  action: (formData: FormData) => Promise<FormState>;
  confirmLabel: string;
  onCancel: () => void;
  onDone: (state: FormState) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(action, onDone);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Field id="reason" label="Lý do" error={errors.reason}>
        <Textarea
          id="reason"
          name="reason"
          rows={3}
          required
          minLength={3}
          {...errorProps("reason", errors.reason)}
        />
      </Field>
      <FormMessage ok={state.ok} message={state.message ?? errors.form} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Quay lại
        </Button>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Đang lưu..." : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
