"use client";

import type { SegmentOption } from "./SegmentedControl";

/** 予想してから確かめるための札。予想を選ぶと、結果が出るまで hint を、出たら result を見せる */
export function Prediction<T extends string>({
  question,
  choices,
  selected,
  onSelect,
  hint,
  result,
}: {
  question: string;
  choices: readonly SegmentOption<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  hint: string;
  result: string | null;
}) {
  return (
    <div className="grid content-start gap-2.5 rounded-xl border border-line bg-card px-4.5 py-4">
      <h3 className="font-bold">予想してから確かめる</h3>
      <p>{question}</p>
      <div role="group" aria-label="予想" className="flex flex-wrap gap-1.5">
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={choice.value === selected}
            onClick={() => onSelect(choice.value)}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm hover:border-muted aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink"
          >
            {choice.label}
          </button>
        ))}
      </div>
      {result ? (
        <p className="rounded-lg bg-accent-soft px-3 py-2.5" aria-live="polite">
          {result}
        </p>
      ) : (
        <p className="text-[13px] text-muted">{hint}</p>
      )}
    </div>
  );
}
