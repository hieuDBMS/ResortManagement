import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";

import { EditorPart } from "@/components/finance/editor-part";
import type { EditorProps } from "@/components/finance/record-editor";
import { RecordSheet } from "@/components/finance/record-sheet";
import { usePart } from "@/components/manager/use-part";

type Props = EditorProps<null, { id?: string }>;

function Editor({ onClose }: Props) {
  return (
    <RecordSheet open onOpenChange={onClose} title="Ghi khoản thu">
      Biểu mẫu
    </RecordSheet>
  );
}

function Screen({ loader }: { loader: () => Promise<ComponentType<Props>> }) {
  const editor = usePart(loader, false);
  return (
    <>
      <button onClick={editor.load}>Tải</button>
      <EditorPart
        editor={editor}
        catalogs={null}
        defaults={{}}
        onClose={() => {}}
        onDone={() => {}}
      />
    </>
  );
}

const load = async () => {
  fireEvent.click(screen.getByText("Tải"));
  await act(async () => {});
};

describe("opening a form on a phone (NFR-11)", () => {
  it("slides in once, also when its code arrives later", async () => {
    const loader = async () => Editor;
    const first = render(<Screen loader={loader} />);
    expect(screen.getByRole("dialog")).not.toHaveAttribute("data-still");
    await load();
    expect(screen.getByText("Biểu mẫu")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveAttribute("data-still");
    first.unmount();

    // Already downloaded: no waiting sheet at all.
    render(<Screen loader={loader} />);
    expect(screen.getByText("Biểu mẫu")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).not.toHaveAttribute("data-still");
  });

  it("says so when the form cannot be downloaded, and tries again", async () => {
    const loader = vi
      .fn<() => Promise<ComponentType<Props>>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Editor);
    render(<Screen loader={loader} />);
    await load();
    expect(screen.getByRole("alert")).toHaveTextContent(/Không tải được/);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await act(async () => {});
    expect(screen.getByText("Biểu mẫu")).toBeInTheDocument();
  });
});
