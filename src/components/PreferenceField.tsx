"use client";
import { useState } from "react";
import { useT } from "@/i18n";
import { Button } from "./Button";

interface Props {
  label: string;
  value?: number;
  required?: boolean;
  min: number;
  max: number;
  digits: number;
  step: number;
  onSave: (value?: number) => void;
}

export function PreferenceField({ label, value, required, min, max, digits, step, onSave }: Props) {
  const { t } = useT();
  const format = (n: number) => n.toFixed(digits).replace(".", ",");
  const [draft, setDraft] = useState(value === undefined ? "" : format(value));
  const n = Number(draft.replace(",", "."));
  const valid = /^\d+([.,]\d+)?$/.test(draft) && n >= min && n <= max && Number(n.toFixed(digits)) === n;
  const adjust = (delta: number) => setDraft(format(Math.min(max, Math.max(min, (valid ? n : value ?? min) + delta))));
  const control = "size-11 rounded-full bg-surface-2 text-xl font-bold";
  return (
    <form className="space-y-2 p-4" onSubmit={(event) => {
      event.preventDefault();
      if (valid) onSave(n);
    }}>
      <div className="text-sm font-semibold">{label}</div>
      <div className="flex items-center gap-2">
        <button type="button" className={control} aria-label={t("set.decrease",{label})} onClick={() => adjust(-step)}>−</button>
        <input aria-label={label} inputMode="decimal" value={draft} aria-invalid={!!draft && !valid}
          className="tnum min-h-12 min-w-0 flex-1 rounded-xl bg-surface-2 text-center text-lg font-bold"
          onChange={e => setDraft(e.target.value.trim())} />
        <button type="button" className={control} aria-label={t("set.increase",{label})} onClick={() => adjust(step)}>+</button>
      </div>
      {draft && !valid && <p role="alert" className="text-sm text-high">{t("pref.invalid",{min,max})}</p>}
      <div className={required && n === value ? "hidden" : "flex flex-wrap gap-2"}>
        {!required && value !== undefined && <Button variant="ghost" onClick={() => onSave(undefined)}>{t("pref.clear")}</Button>}
        <Button type="submit" className="flex-1" disabled={!valid || (value !== undefined && format(value) === format(n))}>{t("pref.save")}</Button>
      </div>
    </form>
  );
}
