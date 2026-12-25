import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Bell, Funnel } from '@/components/icons';

import { AmbientBackground } from '@/components/ambient-background';
import { ArticleDetailSheet } from '@/components/article-detail-sheet';
import { ArticleList } from '@/components/article-list';
import { BottomDock } from '@/components/bottom-dock';
import { FilterSheet } from '@/components/filter-sheet';
import { HomeLoadingState } from '@/components/home-loading-state';
import { TopBar } from '@/components/top-bar';

import { colors } from '@/constants/palette';
import { useArticles } from '@/hooks/use-articles';
import { useAuthToken } from '@/hooks/use-auth-token';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useFavorites } from '@/hooks/use-favorites';
import { useFilter } from '@/hooks/use-filter';
import { usePalette } from '@/hooks/use-palette';
import { formatDateLabel } from '@/utils/date';
import { shiftMonth } from '@/utils/filter-helpers';

export default function AllArticlesScreen() {
  const router = useRouter();
  const [isScrolled, setIsScrolled] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const palette = usePalette();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const fadeIn = useRef(new Animated.Value(0)).current;

  const pageTitle = '全部 OA';
  const currentDate = useMemo(() => formatDateLabel(), []);
  const token = useAuthToken();
  const { favoriteIds, toggleFavorite } = useFavorites();

  const {
    articles,
    isLoading,
    isRefreshing,
    activeArticle,
    activeDetail,
    sheetVisible,
    readIds,
    loadArticles,
    refreshArticles,
    openArticle,
    closeArticle,
    markAllRead,
    hasUnread,
    loadMoreArticles,
    hasMore,
    isLoadingMore,
  } = useArticles(token);

  const filterState = useFilter(articles, isLoading, token);
  const filterStyles = useMemo(
    () => createFilterStyles(palette, colorScheme, viewportWidth, viewportHeight),
    [colorScheme, palette, viewportHeight, viewportWidth]
  );

  const isFilterFetching = filterState.filterResultLoading && filterState.filterActive;

  const loadArticlesWithFade = useCallback(async () => {
    await loadArticles();
    Animated.timing(fadeIn, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [fadeIn, loadArticles]);

  useEffect(() => {
    loadArticlesWithFade();
  }, [loadArticlesWithFade]);

  const handleToggleFavorite = useCallback(
    async (article: import('@/types/article').Article) => {
      const result = await toggleFavorite(article);
      if (!result.ok) {
        Alert.alert('收藏失败', result.error);
      }
    },
    [toggleFavorite]
  );

  const handleCalendarPrev = useCallback(() => {
    if (!filterState.canGoPrevMonth) return;
    filterState.setCalendarMonth(shiftMonth(filterState.calendarMonth, -1));
  }, [filterState]);

  const handleCalendarNext = useCallback(() => {
    if (!filterState.canGoNextMonth) return;
    filterState.setCalendarMonth(shiftMonth(filterState.calendarMonth, 1));
  }, [filterState]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle={colorScheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AmbientBackground variant="home" />
      <TopBar
        variant="explore"
        title={pageTitle}
        dateText={currentDate}
        isScrolled={isScrolled}
        hasUnread={hasUnread}
        onPressAction={markAllRead}
        actions={
          <View style={filterStyles.actionRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="筛选通知"
              onPress={filterState.openFilter}
              style={({ pressed }) => [
                filterStyles.actionButton,
                pressed && filterStyles.actionButtonPressed,
              ]}
            >
              <Funnel size={18} color={palette.stone400} weight="bold" />
              {filterState.filterActive && <View style={filterStyles.filterDot} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="标记全部已读"
              onPress={markAllRead}
              style={({ pressed }) => [
                filterStyles.actionButton,
                pressed && filterStyles.actionButtonPressed,
              ]}
            >
              <Bell size={18} color={palette.stone400} weight="fill" />
              {hasUnread && <View style={filterStyles.bellDot} />}
            </Pressable>
          </View>
        }
      />

      <Animated.View style={[styles.listWrap, { opacity: fadeIn }]}>
        {isLoading || isFilterFetching ? (
          <HomeLoadingState />
        ) : (
          <ArticleList
            articles={filterState.filteredArticles}
            readIds={readIds}
            favoriteIds={favoriteIds}
            isRefreshing={isRefreshing}
            onRefresh={refreshArticles}
            onOpenArticle={openArticle}
            onToggleFavorite={handleToggleFavorite}
            onScrollStateChange={setIsScrolled}
            onLoadMore={loadMoreArticles}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
          />
        )}
      </Animated.View>

      <BottomDock
        activeTab="all"
        onHome={() => router.navigate('/(tabs)')}
        onAll={() => undefined}
        onSettings={() => router.navigate('/(tabs)/settings')}
      />

      <ArticleDetailSheet
        visible={sheetVisible}
        article={activeArticle}
        detail={activeDetail}
        onClose={closeArticle}
      />

      <FilterSheet
        visible={filterState.filterVisible}
        activeTab={filterState.activeTab}
        onTabChange={filterState.setActiveTab}
        onClose={filterState.closeFilter}
        onApply={filterState.applyFilterAndClose}
        onClear={filterState.clearAll}
        filterActive={filterState.filterActive}
        filterCountText={filterState.filterCountText}
        palette={palette}
        filterLoading={filterState.filterLoading}
        filterLoadComplete={filterState.filterLoadComplete}
        filterBaseArticlesCount={filterState.filterBaseArticles.length}
        selectedUnit={filterState.selectedUnit}
        recentUnits={filterState.recentUnits}
        visibleUnits={filterState.visibleUnits}
        canToggleUnits={filterState.canToggleUnits}
        unitExpanded={filterState.unitExpanded}
        onUnitSelect={filterState.handleUnitSelect}
        onToggleExpand={() => filterState.setUnitExpanded((prev) => !prev)}
        isDefaultRange={filterState.isDefaultRange}
        selectedRange={filterState.selectedRange}
        calendarCells={filterState.calendarCells}
        canGoPrevMonth={filterState.canGoPrevMonth}
        canGoNextMonth={filterState.canGoNextMonth}
        calendarMonth={filterState.calendarMonth}
        onCalendarPrev={handleCalendarPrev}
        onCalendarNext={handleCalendarNext}
        onDateSelect={filterState.handleDateSelect}
        onResetToToday={filterState.resetDate}
        styles={filterStyles}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  listWrap: {
    flex: 1,
    paddingTop: 4,
  },
});

function createFilterStyles(
  palette: typeof colors,
  colorScheme: 'light' | 'dark',
  viewportWidth: number,
  viewportHeight: number
) {
  const isWeb = typeof window !== 'undefined' && /web|browser/i.test(window.navigator.userAgent);
  const isNarrow = viewportWidth < 480;
  const isWide = viewportWidth >= 1024;
  const calendarFontScale = isWeb && isNarrow ? 0.9 : 1;
  const calendarAspectRatio = isWeb ? (isWide ? 1 : isNarrow ? 1.15 : 1.05) : 1;
  const overlayPaddingX = isWeb ? 24 : 20;
  const overlayPaddingTop = isWeb ? 64 : 80;
  const cardWidth = isWeb
    ? Math.min(760, Math.max(320, viewportWidth - overlayPaddingX * 2))
    : undefined;
  const calendarWidth = isWeb
    ? Math.min(520, Math.max(280, viewportWidth - overlayPaddingX * 2 - 32))
    : undefined;
  const cardMaxHeight = isWeb ? Math.max(360, Math.min(760, viewportHeight * 0.78)) : '82%';
  const actionBg = colorScheme === 'dark' ? 'rgba(20, 19, 18, 0.9)' : palette.white;
  const actionBorder = colorScheme === 'dark' ? 'rgba(255,255,255,0.08)' : palette.gold100;

  return StyleSheet.create({
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    actionButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: actionBg,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: actionBorder,
    },
    actionButtonPressed: {
      transform: [{ scale: 0.96 }],
    },
    filterDot: {
      position: 'absolute',
      top: 9,
      right: 9,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: palette.gold400,
      borderWidth: 1,
      borderColor: palette.white,
    },
    bellDot: {
      position: 'absolute',
      top: 9,
      right: 9,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: palette.imperial500,
      borderWidth: 1,
      borderColor: palette.white,
    },
    filterOverlay: {
      flex: 1,
      paddingHorizontal: overlayPaddingX,
      paddingTop: overlayPaddingTop,
      alignItems: isWeb ? 'center' : 'stretch',
    },
    filterBackdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(28, 25, 23, 0.4)',
    },
    filterCard: {
      backgroundColor: palette.white,
      borderRadius: isWeb ? 20 : 24,
      padding: isWeb ? 16 : 18,
      borderWidth: 1,
      borderColor: palette.stone100,
      maxHeight: cardMaxHeight as any,
      width: cardWidth,
    },
    filterHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
    },
    filterTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: palette.stone900,
    },
    filterSub: {
      fontSize: 11,
      color: palette.stone400,
      marginTop: 4,
    },
    filterBody: {
      marginTop: 6,
      marginBottom: 12,
    },
    filterBodyContent: {
      paddingBottom: 8,
      gap: 16,
    },
    clearButton: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: palette.stone100,
    },
    clearButtonPressed: {
      transform: [{ scale: 0.96 }],
    },
    clearButtonText: {
      fontSize: 11,
      fontWeight: '700',
      color: palette.stone600,
      letterSpacing: 1,
    },
    section: {
      marginBottom: 14,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: palette.stone700,
      marginBottom: 10,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    sectionAction: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: palette.stone100,
    },
    sectionActionPressed: {
      transform: [{ scale: 0.96 }],
    },
    sectionActionText: {
      fontSize: 10,
      fontWeight: '700',
      color: palette.stone600,
    },
    recentWrap: {
      marginBottom: 10,
      gap: 8,
    },
    recentLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: palette.stone500,
    },
    dateToolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 10,
      flexWrap: 'wrap',
    },
    dateHint: {
      fontSize: 11,
      color: palette.stone500,
    },
    dateGuide: {
      fontSize: 11,
      color: palette.stone400,
      marginBottom: 10,
    },
    chipGroup: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: palette.stone200,
      backgroundColor: palette.white,
    },
    chipSelected: {
      borderColor: palette.gold400,
      backgroundColor: palette.gold50,
    },
    chipPressed: {
      transform: [{ scale: 0.98 }],
    },
    chipText: {
      fontSize: 11,
      fontWeight: '600',
      color: palette.stone600,
    },
    chipTextSelected: {
      color: palette.gold600,
      fontWeight: '700',
    },
    calendarWrap: {
      padding: isWeb ? 10 : 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: palette.stone100,
      backgroundColor: palette.white,
      width: calendarWidth,
      alignSelf: isWeb ? 'center' : 'auto',
    },
    calendarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    calendarNavButton: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.stone100,
    },
    calendarNavDisabled: {
      opacity: 0.4,
    },
    calendarNavPressed: {
      transform: [{ scale: 0.96 }],
    },
    calendarMonthText: {
      fontSize: isWeb ? 12 * calendarFontScale : 13,
      fontWeight: '700',
      color: palette.stone800,
    },
    calendarWeekRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    calendarWeekText: {
      width: '14.28%',
      textAlign: 'center',
      fontSize: isWeb ? 9 * calendarFontScale : 10,
      color: palette.stone400,
      fontWeight: '600',
    },
    calendarGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    calendarCell: {
      width: '14.28%',
      aspectRatio: calendarAspectRatio,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: isWeb ? 8 : 10,
      marginBottom: isWeb ? 3 : 4,
    },
    calendarCellInRange: {
      backgroundColor: palette.gold50,
    },
    calendarCellSelected: {
      backgroundColor: palette.gold100,
    },
    calendarCellDisabled: {
      opacity: 0.35,
    },
    calendarCellPressed: {
      transform: [{ scale: 0.96 }],
    },
    calendarCellText: {
      fontSize: isWeb ? 11 * calendarFontScale : 12,
      color: palette.stone700,
      fontWeight: '600',
    },
    calendarCellTextInRange: {
      color: palette.stone700,
    },
    calendarCellTextSelected: {
      color: palette.gold600,
      fontWeight: '700',
    },
    calendarCellTextDisabled: {
      color: palette.stone300,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 6,
    },
    loadingText: {
      fontSize: 11,
      color: palette.stone500,
    },
    emptyHint: {
      fontSize: 12,
      color: palette.stone400,
    },
    confirmButton: {
      marginTop: 6,
      paddingVertical: 12,
      borderRadius: 16,
      backgroundColor: palette.stone900,
      alignItems: 'center',
    },
    confirmButtonPressed: {
      transform: [{ scale: 0.98 }],
    },
    confirmButtonText: {
      color: palette.white,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 2,
    },
  });
}
