import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { YearMonth } from '../domain/types';
import { palette, radii, spacing } from '../theme/tokens';

interface MonthCalendarProps {
  month: YearMonth;
  selectedDate: string | null; // YYYY-MM-DD
  expenseDates: Set<string>;   // Dates in this month with >=1 non-reversed EXPENSE
  todayIsoDate: string;        // YYYY-MM-DD
  onSelectDate: (date: string | null) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function MonthCalendar({
  month,
  selectedDate,
  expenseDates,
  todayIsoDate,
  onSelectDate,
}: MonthCalendarProps) {
  const [yearStr, monthStr] = month.split('-');
  const year = Number.parseInt(yearStr, 10);
  const monthIdx = Number.parseInt(monthStr, 10) - 1;

  const firstDayOfWeek = new Date(year, monthIdx, 1).getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const cells: Array<{ day: number | null; isoDate: string | null }> = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push({ day: null, isoDate: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const isoDate = `${month}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, isoDate });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, isoDate: null });
  }

  const rows: typeof cells[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }

  return (
    <View style={styles.container}>
      <View style={styles.weekHeader}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekdayLabel}>
            {w}
          </Text>
        ))}
      </View>

      {rows.map((row, rIdx) => (
        <View key={rIdx} style={styles.row}>
          {row.map((cell, cIdx) => {
            if (!cell.day || !cell.isoDate) {
              return <View key={cIdx} style={styles.cellEmpty} />;
            }
            const isSelected = selectedDate === cell.isoDate;
            const isToday = cell.isoDate === todayIsoDate;
            const hasExpense = expenseDates.has(cell.isoDate);

            return (
              <Pressable
                key={cell.isoDate}
                accessibilityRole="button"
                accessibilityLabel={`${cell.isoDate}${isToday ? ', today' : ''}${hasExpense ? ', has expenses' : ''}`}
                onPress={() => onSelectDate(isSelected ? null : cell.isoDate)}
                style={styles.cell}
              >
                <View style={[styles.todayRing, isToday && styles.todayRingActive]}>
                  <View
                    style={[
                      styles.dayCircle,
                      isSelected && !hasExpense && styles.dayCircleSelected,
                      hasExpense && styles.dayCircleExpense,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        (hasExpense || isSelected) && styles.dayTextHighlight,
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.xs,
  },
  weekHeader: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: palette.inkSubtle,
  },
  row: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  cellEmpty: {
    flex: 1,
    height: 40,
  },
  cell: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayRing: {
    width: 34,
    height: 34,
    borderRadius: 999,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  todayRingActive: {
    borderColor: palette.red,
  },
  dayCircle: {
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dayCircleExpense: {
    backgroundColor: palette.red,
  },
  dayCircleSelected: {
    backgroundColor: palette.inkMuted,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '500',
    color: palette.ink,
    fontVariant: ['tabular-nums'],
  },
  dayTextHighlight: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  spendDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: palette.inkSubtle,
    opacity: 0.4,
    marginTop: 2,
  },
  dotSpacer: {
    height: 7,
  },
});
