// OAP-app/components/filter-date-tab.tsx
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CaretLeft, CaretRight } from '@/components/icons';

import { formatMonthLabel, formatDateRangeOption } from '@/utils/filter-helpers';

type FilterDateTabProps = {
  palette: Record<string, string>;
  isDefaultRange: boolean;
  selectedRange: { start: string; end: string } | null;
  calendarCells: Array<{ day: number; dateKey: string; enabled: boolean } | null>;
  canGoPrevMonth: boolean;
  canGoNextMonth: boolean;
  calendarMonth: string;
  onCalendarPrev: () => void;
  onCalendarNext: () => void;
  onDateSelect: (dateKey: string) => void;
  onResetToToday: () => void;
  styles: Record<string, any>;
};

export function FilterDateTab({
  palette,
  isDefaultRange,
  selectedRange,
  calendarCells,
  canGoPrevMonth,
  canGoNextMonth,
  calendarMonth,
  onCalendarPrev,
  onCalendarNext,
  onDateSelect,
  onResetToToday,
  styles,
}: FilterDateTabProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{'发布日期'}</Text>
      <View style={styles.dateToolbar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="今天"
          onPress={onResetToToday}
          style={({ pressed }) => [
            styles.chip,
            isDefaultRange && styles.chipSelected,
            pressed && styles.chipPressed,
          ]}
        >
          <Text
            style={[
              styles.chipText,
              isDefaultRange && styles.chipTextSelected,
            ]}
          >
            今天
          </Text>
        </Pressable>
        {selectedRange && (
          <Text style={styles.dateHint}>
            已选{formatDateRangeOption(selectedRange)}
          </Text>
        )}
      </View>

      <Text style={styles.dateGuide}>先选开始日期，再选结束日期</Text>

      <View style={styles.calendarWrap}>
        <View style={styles.calendarHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="上一个月"
            onPress={canGoPrevMonth ? onCalendarPrev : undefined}
            style={({ pressed }) => [
              styles.calendarNavButton,
              !canGoPrevMonth && styles.calendarNavDisabled,
              pressed && canGoPrevMonth && styles.calendarNavPressed,
            ]}
          >
            <CaretLeft
              size={16}
              color={canGoPrevMonth ? palette.stone600 : palette.stone300}
              weight="bold"
            />
          </Pressable>
          <Text style={styles.calendarMonthText}>
            {formatMonthLabel(calendarMonth)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="下一个月"
            onPress={canGoNextMonth ? onCalendarNext : undefined}
            style={({ pressed }) => [
              styles.calendarNavButton,
              !canGoNextMonth && styles.calendarNavDisabled,
              pressed && canGoNextMonth && styles.calendarNavPressed,
            ]}
          >
            <CaretRight
              size={16}
              color={canGoNextMonth ? palette.stone600 : palette.stone300}
              weight="bold"
            />
          </Pressable>
        </View>

        <View style={styles.calendarWeekRow}>
          {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
            <Text key={label} style={styles.calendarWeekText}>
              {label}
            </Text>
          ))}
        </View>

        <View style={styles.calendarGrid}>
          {calendarCells.map((cell, index) => {
            if (!cell) {
              return <View key={`blank-${index}`} style={styles.calendarCell} />;
            }
            const range = selectedRange;
            const inRange = range
              ? cell.dateKey >= range.start && cell.dateKey <= range.end
              : false;
            const isRangeStart = range ? cell.dateKey === range.start : false;
            const isRangeEnd = range ? cell.dateKey === range.end : false;
            const isSelected = isRangeStart || isRangeEnd;
            return (
              <Pressable
                key={cell.dateKey}
                accessibilityRole="button"
                accessibilityLabel={`选择${cell.dateKey}`}
                disabled={!cell.enabled}
                onPress={() => onDateSelect(cell.dateKey)}
                style={({ pressed }) => [
                  styles.calendarCell,
                  inRange && styles.calendarCellInRange,
                  isSelected && styles.calendarCellSelected,
                  !cell.enabled && styles.calendarCellDisabled,
                  pressed && cell.enabled && styles.calendarCellPressed,
                ]}
              >
                <Text
                  style={[
                    styles.calendarCellText,
                    inRange && styles.calendarCellTextInRange,
                    isSelected && styles.calendarCellTextSelected,
                    !cell.enabled && styles.calendarCellTextDisabled,
                  ]}
                >
                  {cell.day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
