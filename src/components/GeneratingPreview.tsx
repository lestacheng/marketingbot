"use client";

/** Progressive reveal / shimmer while image, video, or edit jobs run. */
export function GeneratingPreview({
  label,
  aspect = "4:5",
}: {
  label: string;
  aspect?: string;
}) {
  const [w, h] = aspect.split(":").map(Number);
  const ratio = w && h ? w / h : 4 / 5;
  return (
    <div
      className="gen-stream"
      role="status"
      aria-live="polite"
      aria-label={label}
      style={{ aspectRatio: String(ratio) }}
      data-testid="generating-preview"
    >
      <div className="gen-stream-canvas" aria-hidden="true">
        <div className="gen-stream-noise" />
        <div className="gen-stream-sweep" />
        <div className="gen-stream-reveal" />
      </div>
      <p className="gen-stream-label">{label}</p>
    </div>
  );
}
