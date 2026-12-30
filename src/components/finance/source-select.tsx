"use client";

import { Plus, X } from "lucide-react";
import { useState, useTransition, type ComponentProps } from "react";

import {
  saveIncomeSource,
  type FormState,
} from "@/app/(manager)/finance/actions";
import { useBook } from "@/components/finance/book";
import { FormMessage, NativeSelect } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cleanName,
  SOURCE_NAME_LENGTH,
  suggestedSources,
} from "@/lib/finance/sources";

const OFFLINE = "Đang mất mạng nên chưa lưu. Hãy thử lại khi có mạng.";
/** Trying again is safe: a name that is there already is found, not added twice. */
const NO_ANSWER = "Không kết nối được máy chủ. Hãy bấm lại khi có mạng.";

/** Saves a source of income (FR-F24) in the open book and keeps the answer until `clear`. */
export function useSaveSource() {
  const book = useBook();
  const [result, setResult] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  function save(
    source: Omit<Parameters<typeof saveIncomeSource>[0], "book">,
    onSaved?: (id: string) => void,
  ) {
    if (!navigator.onLine) {
      setResult({ message: OFFLINE });
      return;
    }
    startTransition(async () => {
      let state: FormState;
      try {
        state = await saveIncomeSource({ ...source, book });
      } catch {
        state = { message: NO_ANSWER };
      }
      setResult(state);
      if (state.ok && state.id) onSaved?.(state.id);
    });
  }
  return { save, pending, result, clear: () => setResult({}) };
}

type Choice = { value: string; label: string };

/**
 * A field for the name of a new source of income, with what the farm sells one tap away
 * (FR-F24). It stands inside the income form, so it is no form of its own.
 */
export function NewSource({
  id,
  names,
  onAdded,
  onCancel,
}: {
  id?: string;
  /** The sources in use: those need no suggestion. */
  names: string[];
  onAdded: (source: Choice) => void;
  /** Leads back to the list; without it the field always stays. */
  onCancel?: () => void;
}) {
  const [name, setName] = useState("");
  const { save, pending, result } = useSaveSource();
  const suggestions = suggestedSources(useBook(), names);

  function add(wanted: string) {
    if (pending || !cleanName(wanted)) return;
    save({ name: wanted, is_active: true }, (value) => {
      setName("");
      onAdded({ value, label: cleanName(wanted) });
    });
  }

  return (
    <div className="space-y-2">
      {suggestions.length > 0 ? (
        <div role="group" aria-label="Gợi ý" className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={pending}
              onClick={() => add(suggestion)}
            >
              <Plus aria-hidden />
              {suggestion}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Input
          id={id}
          aria-label="Tên nguồn thu mới"
          placeholder="Ví dụ: Bán trái cây"
          autoComplete="off"
          // The browser says it when the income is saved with this still open.
          ref={(input) =>
            input?.setCustomValidity(
              onCancel ? "Bấm “Thêm” để tạo nguồn thu này trước đã." : "",
            )
          }
          autoFocus={Boolean(onCancel)}
          maxLength={SOURCE_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            // Enter can also end a letter that the keyboard is putting together.
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            add(name);
          }}
        />
        <Button
          type="button"
          disabled={pending || !cleanName(name)}
          onClick={() => add(name)}
        >
          Thêm
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Quay lại danh sách nguồn thu"
            onClick={onCancel}
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>
      <FormMessage ok={result.ok} message={result.message} />
    </div>
  );
}

/** The last entry of the drop-down; no source has this id. */
const ADD = "new";

/** The source of an income. One that is missing is added on the spot (FR-F24). */
export function SourceSelect({
  id,
  options,
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, "value" | "onChange"> & {
  value: string;
  onValueChange: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  /** Shown until the list from the server has it. */
  const [added, setAdded] = useState<Choice | null>(null);
  /** Back from adding: the list takes the focus that the field had. */
  const [returned, setReturned] = useState(false);

  function leave() {
    setAdding(false);
    setReturned(true);
  }

  if (adding) {
    return (
      <NewSource
        id={id}
        names={options.map(({ label }) => label)}
        onAdded={(source) => {
          setAdded(source);
          onValueChange(source.value);
          leave();
        }}
        onCancel={leave}
      />
    );
  }
  const missing = added && !options.some((o) => o.value === added.value);
  return (
    <NativeSelect
      {...props}
      id={id}
      value={value}
      autoFocus={returned}
      onChange={(event) =>
        event.target.value === ADD
          ? setAdding(true)
          : onValueChange(event.target.value)
      }
      options={[
        ...options,
        ...(missing ? [added] : []),
        { value: ADD, label: "+ Nguồn thu mới…" },
      ]}
    />
  );
}
