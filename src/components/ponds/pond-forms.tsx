"use client";

import { useState, useTransition, type ReactNode } from "react";

import type { FormState } from "@/app/(manager)/finance/actions";
import {
  endCrop,
  savePond,
  saveStocking,
  startCrop,
} from "@/app/(manager)/fish/ponds/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  NativeSelect,
  SaveButton,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { Choices, FormSection } from "@/components/inventory/parts";
import { Hint, NumberInput } from "@/components/ponds/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { readNumber } from "@/lib/ponds/forms";
import type { Crop, Pond, PondAcid } from "@/lib/ponds/types";
import { formatReading } from "@/lib/ponds/water";
import { newRequestId } from "@/lib/request-id";

/** Forms of a pond and of a crop in it (FR-N01, FR-N02). Mount one to open it. */

type FormProps = {
  onClose: () => void;
  onDone: (state: FormState) => void;
};

function PondSheet({
  title,
  description,
  save,
  saved,
  action,
  onClose,
  onDone,
  children,
}: FormProps & {
  title: string;
  description?: string;
  /** What the button says. */
  save: string;
  /** The record that is edited; a new one gets its id here. */
  saved?: { id: string; updated_at: string };
  action: (form: FormData) => Promise<FormState>;
  children: (errors: Record<string, string | undefined>) => ReactNode;
}) {
  const [requestId] = useState(newRequestId);
  const { state, pending, onSubmit, errors } = useSubmit(action, onDone);
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={title}
      description={description}
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col px-4"
      >
        {saved ? (
          <>
            <input type="hidden" name="id" value={saved.id} />
            <input type="hidden" name="updated_at" value={saved.updated_at} />
          </>
        ) : (
          <input type="hidden" name="request_id" value={requestId} />
        )}
        <div className="flex-1 space-y-4 pb-4">{children(errors)}</div>
        <FormFooter>
          <FormMessage message={state.message ?? errors.form} />
          <SlowNote pending={pending} />
          <SaveButton pending={pending} amount={null}>
            {save}
          </SaveButton>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}

const plain = (value: number | null | undefined) =>
  value === null || value === undefined ? undefined : formatReading(value);

export function PondForm({ pond, ...props }: FormProps & { pond?: Pond }) {
  const [acid, setAcid] = useState<PondAcid>(pond?.acid ?? "heavy");
  return (
    <PondSheet
      title={pond ? `Sửa ${pond.name}` : "Thêm ao"}
      description="Diện tích và độ sâu dùng để tính lượng vôi, thức ăn."
      save={pond ? "Lưu thay đổi" : "Thêm ao"}
      saved={pond}
      action={savePond}
      {...props}
    >
      {(errors) => (
        <>
          <Field id="name" label="Tên ao" error={errors.name}>
            <Input
              id="name"
              name="name"
              maxLength={40}
              autoComplete="off"
              placeholder="Ao 1"
              defaultValue={pond?.name}
              {...errorProps("name", errors.name)}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="area_m2" label="Mặt nước" error={errors.area_m2}>
              <NumberInput
                id="area_m2"
                name="area_m2"
                unit="m²"
                defaultValue={plain(pond?.area_m2)}
                {...errorProps("area_m2", errors.area_m2)}
              />
            </Field>
            <Field id="depth_m" label="Độ sâu nước" error={errors.depth_m}>
              <NumberInput
                id="depth_m"
                name="depth_m"
                unit="m"
                defaultValue={plain(pond?.depth_m ?? 1.5)}
                {...errorProps("depth_m", errors.depth_m)}
              />
            </Field>
          </div>
          <div className="space-y-2">
            <Choices
              legend="Đất, nước ở ao"
              name="acid"
              value={acid}
              onChange={setAcid}
              options={[
                { value: "heavy", label: "Phèn nặng" },
                { value: "light", label: "Ít phèn" },
              ]}
            />
            <input type="hidden" name="acid" value={acid} />
            <Hint>
              {acid === "heavy"
                ? "Nước có váng vàng, pH hay dưới 7: vôi gấp đôi, đo pH hai lần mỗi ngày."
                : "pH thường từ 7 trở lên: đo pH hai ngày một lần."}
            </Hint>
          </div>
          <Field id="note" label="Ghi chú" error={errors.note}>
            <Textarea
              id="note"
              name="note"
              maxLength={500}
              placeholder="Nguồn nước, quạt, máy bơm"
              defaultValue={pond?.note ?? undefined}
            />
          </Field>
        </>
      )}
    </PondSheet>
  );
}

export function StartForm({
  pond,
  today,
  ...props
}: FormProps & { pond: Pond; today: string }) {
  return (
    <PondSheet
      title={`Vụ mới ở ${pond.name}`}
      description="Tính từ ngày bắt đầu cải tạo ao. Cá giống ghi sau, khi thả."
      save="Bắt đầu vụ nuôi"
      action={startCrop}
      {...props}
    >
      {(errors) => (
        <>
          <input type="hidden" name="pond_id" value={pond.id} />
          <Field id="started_on" label="Ngày bắt đầu" error={errors.started_on}>
            <Input
              id="started_on"
              name="started_on"
              type="date"
              max={today}
              defaultValue={today}
              {...errorProps("started_on", errors.started_on)}
            />
          </Field>
          <Species />
        </>
      )}
    </PondSheet>
  );
}

const Species = ({ value = "Cá rô phi" }: { value?: string }) => (
  <Field id="species" label="Loại cá">
    <Input
      id="species"
      name="species"
      maxLength={60}
      list="pond-species"
      autoComplete="off"
      defaultValue={value}
    />
    <datalist id="pond-species">
      {["Cá rô phi", "Cá rô phi đơn tính", "Cá diêu hồng"].map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  </Field>
);

/** Fish for each square metre that the extension service allows in a pond without much air. */
const DENSITY = [2, 3];

export function StockingForm({
  crop,
  pond,
  today,
  ...props
}: FormProps & { crop: Crop; pond: Pond; today: string }) {
  const [count, setCount] = useState(plain(crop.stocked_count) ?? "");
  const fish = readNumber(count);
  const density = fish ? fish / pond.area_m2 : null;
  const [low, high] = DENSITY.map((per) =>
    formatReading(Math.round(per * pond.area_m2)),
  );
  return (
    <PondSheet
      title={crop.stocked_on ? "Cá giống và kế hoạch" : "Thả cá giống"}
      description={pond.name}
      save={crop.stocked_on ? "Lưu thay đổi" : "Ghi ngày thả giống"}
      saved={crop}
      action={saveStocking}
      {...props}
    >
      {(errors) => (
        <>
          <Species value={crop.species} />
          <Field id="stocked_on" label="Ngày thả" error={errors.stocked_on}>
            <Input
              id="stocked_on"
              name="stocked_on"
              type="date"
              min={crop.started_on}
              max={today}
              defaultValue={crop.stocked_on ?? today}
              {...errorProps("stocked_on", errors.stocked_on)}
            />
          </Field>
          <Field
            id="stocked_count"
            label="Số con thả"
            error={errors.stocked_count}
          >
            <NumberInput
              id="stocked_count"
              name="stocked_count"
              unit="con"
              inputMode="numeric"
              value={count}
              onChange={(event) => setCount(event.target.value)}
              {...errorProps("stocked_count", errors.stocked_count)}
            />
            <Hint>
              {density
                ? `${formatReading(Math.round(density * 10) / 10)} con/m². `
                : ""}
              Nên thả 2–3 con/m²: {low}–{high} con.
              {density && density > 4
                ? " Thả dày hơn 4 con thì phải có quạt nước chạy đêm."
                : ""}
            </Hint>
          </Field>
          <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-3">
            <Field id="size" label="Cỡ cá giống" error={errors.size}>
              <NumberInput
                id="size"
                name="size"
                defaultValue={plain(crop.stocked_grams)}
                {...errorProps("size", errors.size)}
              />
            </Field>
            <Field id="size_unit" label="Tính bằng">
              <NativeSelect
                id="size_unit"
                name="size_unit"
                defaultValue="grams"
                options={[
                  { value: "grams", label: "gam/con" },
                  { value: "per_kg", label: "con/kg" },
                ]}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 tiny:grid-cols-1">
            <Field id="seed_cost" label="Tiền giống" error={errors.seed_cost}>
              <MoneyInput
                id="seed_cost"
                name="seed_cost"
                defaultValue={crop.seed_cost}
                {...errorProps("seed_cost", errors.seed_cost)}
              />
            </Field>
            <Field id="seed_source" label="Trại giống">
              <Input
                id="seed_source"
                name="seed_source"
                maxLength={200}
                autoComplete="off"
                defaultValue={crop.seed_source ?? undefined}
              />
            </Field>
          </div>
          <FormSection
            title="Kế hoạch bán"
            hint="Để tính ngày đạt cỡ và lãi dự kiến. Sửa lúc nào cũng được."
          >
            <div className="grid grid-cols-2 gap-3 tiny:grid-cols-1">
              <Field
                id="target_grams"
                label="Bán khi cá đạt"
                error={errors.target_grams}
              >
                <NumberInput
                  id="target_grams"
                  name="target_grams"
                  unit="gam"
                  defaultValue={plain(crop.target_grams)}
                  {...errorProps("target_grams", errors.target_grams)}
                />
              </Field>
              <Field
                id="survival_pct"
                label="Tỷ lệ sống"
                error={errors.survival_pct}
              >
                <NumberInput
                  id="survival_pct"
                  name="survival_pct"
                  unit="%"
                  defaultValue={plain(crop.survival_pct)}
                  {...errorProps("survival_pct", errors.survival_pct)}
                />
              </Field>
              <Field
                id="sale_price"
                label="Giá bán dự kiến, 1 kg"
                error={errors.sale_price}
              >
                <MoneyInput
                  id="sale_price"
                  name="sale_price"
                  defaultValue={crop.sale_price}
                  {...errorProps("sale_price", errors.sale_price)}
                />
              </Field>
            </div>
          </FormSection>
        </>
      )}
    </PondSheet>
  );
}

export function EndForm({
  crop,
  pond,
  today,
  unsold,
  ...props
}: FormProps & {
  crop: Crop;
  pond: Pond;
  today: string;
  /** No sale was written down. */
  unsold: boolean;
}) {
  const ended = crop.ended_on !== null;
  return (
    <PondSheet
      title={ended ? "Bài học của vụ này" : `Kết thúc vụ ở ${pond.name}`}
      description={
        ended
          ? undefined
          : "Khi ao đã bán hết cá. Nhật ký được khóa lại, mở lại lúc nào cũng được."
      }
      save={ended ? "Lưu" : "Kết thúc vụ"}
      saved={crop}
      action={endCrop}
      {...props}
    >
      {(errors) => (
        <>
          {unsold && !ended ? (
            <p className="rounded-xl bg-muted px-3 py-2.5 text-sm">
              Chưa ghi lần bán nào. Ghi “Bán cá” trước thì tổng kết mới có lãi
              lỗ.
            </p>
          ) : null}
          <Field id="ended_on" label="Ngày kết thúc" error={errors.ended_on}>
            <Input
              id="ended_on"
              name="ended_on"
              type="date"
              min={crop.stocked_on ?? crop.started_on}
              max={today}
              defaultValue={crop.ended_on ?? today}
              {...errorProps("ended_on", errors.ended_on)}
            />
          </Field>
          <Field id="lessons" label="Rút kinh nghiệm">
            <Textarea
              id="lessons"
              name="lessons"
              maxLength={4000}
              className="min-h-32"
              placeholder="Điều làm tốt, điều cần đổi ở vụ sau"
              defaultValue={crop.lessons ?? undefined}
            />
          </Field>
        </>
      )}
    </PondSheet>
  );
}

export type Question = {
  title: string;
  text: string;
  /** What the button says. */
  yes: string;
  destructive?: boolean;
  run: () => Promise<FormState>;
};

/** Asks once before something that a tap should not do by itself. */
export function AskDialog({
  question,
  onClose,
  onDone,
}: FormProps & { question: Question }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function confirm() {
    if (!navigator.onLine) {
      setError("Đang mất mạng nên chưa làm được. Hãy thử lại khi có mạng.");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await question.run();
        if (state.ok) onDone(state);
        else setError(state.message);
      } catch {
        setError("Không kết nối được máy chủ. Hãy bấm lại khi có mạng.");
      }
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{question.title}</DialogTitle>
          <DialogDescription>{question.text}</DialogDescription>
        </DialogHeader>
        <FormMessage message={error} />
        <SlowNote pending={pending} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Quay lại
          </Button>
          <Button
            variant={question.destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={confirm}
          >
            {pending ? "Đang lưu..." : question.yes}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
