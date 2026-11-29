export function Readout({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="grid min-w-0 gap-0.5 rounded-lg border border-panel-grid px-2.5 py-2">
      <span className="text-xs text-panel-muted">{label}</span>
      <span className="font-mono text-xl font-medium text-panel-ink">
        {value}
        {unit && <small className="ml-1 text-xs text-panel-muted">{unit}</small>}
      </span>
    </div>
  );
}
