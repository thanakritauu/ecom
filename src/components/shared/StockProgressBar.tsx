export function StockProgressBar(props: { stockLeft: number; stockTotal: number; /** Tighter bar↔label gap for the list-view product card. */ compact?: boolean }) {
  // Fills as stock sells out: 1 left of 30 is almost a full bar (inverse of "เหลืออีก X ชิ้น").
  const sold = () => Math.max(0, Math.min(props.stockTotal, props.stockTotal - props.stockLeft));
  const percent = () => (props.stockTotal > 0 ? (sold() / props.stockTotal) * 100 : 0);
  return (
    <div class="flex w-full flex-col" classList={{ "gap-2": !props.compact, "gap-1": props.compact }}>
      <div
        class="h-1.5 w-full overflow-hidden rounded-pill bg-surface-gray"
        role="progressbar"
        aria-valuenow={sold()}
        aria-valuemin={0}
        aria-valuemax={props.stockTotal}
        aria-label="ขายไปแล้ว"
        aria-valuetext={`เหลือสินค้า ${props.stockLeft} จาก ${props.stockTotal} ชิ้น`}
      >
        <div
          class="h-full rounded-pill bg-brand-yellow transition-[width] duration-500 ease-out"
          style={{ width: `${percent()}%` }}
        />
      </div>
      {/* 14px Medium in every card layout (grid and list). */}
      <p class="text-sm font-medium text-system-red">
        เหลืออีก {props.stockLeft} ชิ้น
      </p>
    </div>
  );
}
