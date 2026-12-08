"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BentoIcon } from "@/components/dashboard/bento/icons";
import { dateKeyToDate, formatDateKeyLabel, toDateKey } from "@/lib/dashboard-analytics-utils";

export function AnalyticsDatePickerField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (key: string) => void;
  min?: string;
  max?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = dateKeyToDate(value);
  const minDate = min ? dateKeyToDate(min) : undefined;
  const maxDate = max ? dateKeyToDate(max) : undefined;

  return (
    <div className="min-w-[11.5rem]">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="h-10 w-full justify-start font-medium text-slate-800"
            aria-label={`${label} date`}
          >
            <BentoIcon name="calendar" className="h-4 w-4 text-slate-400" />
            {formatDateKeyLabel(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-2" align="start">
          <Calendar
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              if (!date) return;
              onChange(toDateKey(date));
              setOpen(false);
            }}
            disabled={[
              ...(minDate ? [{ before: minDate }] : []),
              ...(maxDate ? [{ after: maxDate }] : []),
            ]}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}