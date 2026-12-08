"use client";

import { DayPicker, type Matcher } from "react-day-picker";
import { cn } from "@/lib/utils";
import "react-day-picker/style.css";

export type CalendarProps = {
  className?: string;
  selected?: Date;
  onSelect?: (date: Date | undefined) => void;
  disabled?: Matcher | Matcher[];
  defaultMonth?: Date;
};

export function Calendar({
  className,
  selected,
  onSelect,
  disabled,
  defaultMonth,
}: CalendarProps) {
  return (
    <DayPicker
      mode="single"
      className={cn("rdp-dashboard p-0", className)}
      selected={selected}
      onSelect={onSelect}
      disabled={disabled}
      defaultMonth={defaultMonth ?? selected}
      showOutsideDays
    />
  );
}