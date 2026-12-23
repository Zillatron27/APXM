export interface FilterOption<T extends string> {
  id: T;
  label: string;
  /** Omit where a count would not fit or help. */
  count?: number;
}

interface FilterBarProps<T extends string> {
  options: FilterOption<T>[];
  activeFilters: ReadonlySet<T>;
  onChange: (filter: T) => void;
}

/**
 * Horizontal filter bar for views.
 * Format: LABEL (count), or LABEL alone, with active indicator.
 * Supports multi-select: tapping toggles individual filters,
 * "ALL" resets to show everything.
 * Dense display: the tap area reaches 12px above and below the label and
 * halfway to its neighbours without changing how it looks. Padding does that,
 * not a pseudo-element: Firefox ignores taps on a button's overflow.
 */
export function FilterBar<T extends string>({
  options,
  activeFilters,
  onChange,
}: FilterBarProps<T>) {
  return (
    <div className="flex gap-4 text-xs font-mono mb-3">
      {options.map((option) => (
        <button
          key={option.id}
          onClick={() => onChange(option.id)}
          className="group -mx-2 -my-3 px-2 py-3"
        >
          <span
            className={`block pb-1 transition-colors ${
              activeFilters.has(option.id)
                ? 'text-prun-yellow border-b border-prun-yellow'
                : 'text-apxm-text/70 group-hover:text-apxm-text'
            }`}
          >
            {option.label}
            {option.count !== undefined && ` (${option.count})`}
          </span>
        </button>
      ))}
    </div>
  );
}
