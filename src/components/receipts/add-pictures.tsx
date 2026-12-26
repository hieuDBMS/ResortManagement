"use client";

import { Camera, ImagePlus } from "lucide-react";
import { useRef } from "react";

import { Button } from "@/components/ui/button";

/** "Chụp ảnh" and "Chọn ảnh" for the bill of a record that is saved already (FR-F26). */
export function AddPictures({ onPick }: { onPick: (files: File[]) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    onPick(Array.from(event.target.files ?? []));
    event.target.value = ""; // the same file can be picked again
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        className="max-sm:flex-1"
        onClick={() => cameraRef.current?.click()}
      >
        <Camera aria-hidden />
        Chụp ảnh
      </Button>
      <Button
        type="button"
        variant="outline"
        className="max-sm:flex-1"
        onClick={() => fileRef.current?.click()}
      >
        <ImagePlus aria-hidden />
        Chọn ảnh / PDF
      </Button>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-label="Chụp ảnh hóa đơn"
        onChange={pick}
      />
      <input
        ref={fileRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
        className="hidden"
        aria-label="Chọn ảnh hóa đơn"
        onChange={pick}
      />
    </div>
  );
}

/** Said in place of the buttons until the owner has connected Drive. */
export const NOT_CONNECTED =
  "Chưa nối Google Drive nên chưa lưu được ảnh hóa đơn.";
