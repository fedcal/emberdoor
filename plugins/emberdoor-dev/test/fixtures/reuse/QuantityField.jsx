export function QuantityField({ value, label, max = Infinity, size = 'normal', disabled, error, children, onChange }) {
  return (
    <label className={`quantity ${size}`}>
      {label}
      <input type="number" value={value} max={max} disabled={disabled} aria-invalid={Boolean(error)} onChange={(e) => onChange(Number(e.target.value))} />
      {error ?? children}
    </label>
  );
}
