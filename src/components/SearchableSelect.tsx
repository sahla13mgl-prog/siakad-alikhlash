import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Ketik untuk mencari...',
  emptyText = 'Tidak ada hasil yang cocok.',
  ariaLabel,
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const normQ = q.replace(/['`’\s-]/g, '');
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.sublabel || ''} ${opt.keywords || ''}`.toLowerCase();
      if (hay.includes(q)) return true;
      return hay.replace(/['`’\s-]/g, '').includes(normQ);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-left text-xs text-[#263238] hover:border-[#90A4AE] focus:border-[#546E7A] focus:outline-none disabled:bg-[#F5F7FA] disabled:opacity-60"
      >
        <span className={`truncate ${selected ? 'text-[#263238]' : 'text-[#78909C]'}`}>
          {selected ? (
            <>
              <span className="font-medium">{selected.label}</span>
              {selected.sublabel ? (
                <span className="ml-1.5 text-[11px] text-[#78909C]">{selected.sublabel}</span>
              ) : null}
            </>
          ) : (
            placeholder
          )}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#78909C]" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-lg border border-[#CFD8DC] bg-white shadow-lg">
          <div className="relative border-b border-[#ECEFF1] p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78909C]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-md border border-[#CFD8DC] bg-[#F5F7FA] py-1.5 pl-7 pr-7 text-xs text-[#263238] focus:border-[#546E7A] focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#78909C] hover:text-[#263238]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <ul className="max-h-56 overflow-y-auto divide-y divide-[#ECEFF1]">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[#78909C]">{emptyText}</li>
            ) : (
              filtered.map((opt) => {
                const isActive = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'bg-[#ECEFF1] font-semibold text-[#263238]'
                          : 'text-[#37474F] hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {opt.sublabel && (
                        <span className="shrink-0 text-[10px] text-[#78909C]">{opt.sublabel}</span>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
