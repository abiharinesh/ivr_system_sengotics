import 'dart:math' as math;

import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:makkal_kural/config/app_theme.dart';
import 'package:makkal_kural/features/dashboard/data/dashboard_models.dart';

/// Renders one panel of a role's dashboard.
///
/// The widget type comes from the database, so this switches on it rather than
/// being wired per screen. An unrecognised type falls through to the counter
/// rendering instead of throwing: the catalogue is editable from the super
/// admin console and can gain entries without a client release.
///
/// Charts are drawn with `fl_chart` rather than by hand. It was already a
/// dependency and unused, and a hand-rolled painter cannot give a government
/// officer a tooltip telling them which day the spike was.
class DashboardWidgetCard extends StatefulWidget {
  const DashboardWidgetCard({
    super.key,
    required this.data,
    this.onOpen,
    this.accentColor,
  });

  final DashboardWidgetData data;
  final void Function(String route)? onOpen;
  final Color? accentColor;

  @override
  State<DashboardWidgetCard> createState() => _DashboardWidgetCardState();
}

class _DashboardWidgetCardState extends State<DashboardWidgetCard> {
  DashboardWidgetData get data => widget.data;

  Color get _roleAccent => widget.accentColor ?? AppTheme.primary;

  Color get _accent => switch (data.tone) {
        WidgetTone.good => AppTheme.accent,
        WidgetTone.warn => AppTheme.warning,
        WidgetTone.bad => AppTheme.error,
        WidgetTone.neutral => _roleAccent,
      };

  /// A palette for multi-series charts. Ordered so neighbouring slices stay
  /// distinguishable rather than shading into one another.
  static const _palette = [
    Color(0xFF2563EB),
    Color(0xFF10B981),
    Color(0xFFF59E0B),
    Color(0xFF8B5CF6),
    Color(0xFF0EA5E9),
    Color(0xFFEC4899),
    Color(0xFF14B8A6),
    Color(0xFFF97316),
    Color(0xFF6366F1),
    Color(0xFF84CC16),
  ];

  @override
  Widget build(BuildContext context) {
    final tappable = data.route != null && widget.onOpen != null;

    return Container(
      decoration: BoxDecoration(
        color: AppTheme.bgCard,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: data.tone == WidgetTone.bad
              ? AppTheme.error.withValues(alpha: 0.28)
              : AppTheme.stroke,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          hoverColor: _roleAccent.withValues(alpha: 0.03),
          onTap: tappable ? () => widget.onOpen!(data.route!) : null,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                _header(tappable),
                const SizedBox(height: 14),
                Flexible(child: RepaintBoundary(child: _body())),
              ],
            ),
          ),
        ),
      ),
    );
  }

  // ── Header ─────────────────────────────────────────────────────────────────

  Widget _header(bool tappable) {
    final isMetric = data.widgetType == 'kpi' || data.widgetType == 'counter';
    if (isMetric) {
      return Row(
        children: [
          Expanded(
            child: Text(
              data.title.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10.5,
                letterSpacing: 0.6,
                fontWeight: FontWeight.w700,
                color: AppTheme.textMuted,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(
              color: _accent.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(9),
            ),
            child: Icon(
            data.code == 'complaints_overdue'
                ? Icons.warning_amber_rounded
                : _iconFor(data.dataSource),
            size: 16,
            color: _accent,
          ),
          ),
        ],
      );
    }

    return Row(
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: _accent.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(_iconFor(data.dataSource), size: 18, color: _accent),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            data.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14,
              height: 1.25,
              fontWeight: FontWeight.w700,
              color: AppTheme.textPrimary,
            ),
          ),
        ),
        if (tappable)
          Icon(
            Icons.arrow_outward_rounded,
            size: 15,
            color: AppTheme.textMuted,
          ),
      ],
    );
  }

  Widget _body() {
    if (data.hasError) return _errorBody();

    switch (data.widgetType) {
      case 'bar_chart':
        return data.series.length > 12 ? _trendChart() : _barChart();
      case 'pie_chart':
        return _pieChart();
      case 'table':
        return _table();
      case 'map':
        return _map();
      case 'kpi':
        return _kpi();
      case 'counter':
      default:
        return _counter();
    }
  }

  Widget _errorBody() {
    return Row(
      children: [
        Icon(Icons.cloud_off_rounded, size: 17, color: AppTheme.textMuted),
        const SizedBox(width: 9),
        Expanded(
          child: Text(
            data.error!,
            style: TextStyle(fontSize: 12.5, color: AppTheme.textMuted),
          ),
        ),
      ],
    );
  }

  // ── Counter ────────────────────────────────────────────────────────────────

  String get _formattedValue {
    final v = data.value;
    if (v == null) return '—';
    final prefix = data.code == 'tax_collected' ? '₹' : '';
    final suffix = (data.code == 'sla_compliance' ||
            data.code == 'collection_progress')
        ? '%'
        : data.code == 'resolution_time'
            ? ' hrs'
            : '';
    if (v is int || v == v.roundToDouble()) {
      return '$prefix${NumberFormat.decimalPattern('en_IN').format(v.round())}$suffix';
    }
    return '$prefix${v.toStringAsFixed(1)}$suffix';
  }

  Widget _counter() {
    final toneLabel = switch (data.tone) {
      WidgetTone.good => 'On Track',
      WidgetTone.warn => 'Attention',
      WidgetTone.bad => 'Critical',
      WidgetTone.neutral => null,
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Flexible(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  _formattedValue,
                  style: TextStyle(
                    fontSize: 28,
                    height: 1.05,
                    letterSpacing: -0.7,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                  ),
                ),
              ),
            ),
            if (data.delta != null && data.delta != 0) ...[
              const SizedBox(width: 8),
              _deltaChip(data.delta!),
            ] else if (toneLabel != null) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: _accent.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  toneLabel,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: _accent,
                  ),
                ),
              ),
            ],
          ],
        ),
        if (data.caption != null) ...[
          const SizedBox(height: 8),
          Text(
            data.caption!,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11.5,
              color: AppTheme.textMuted,
            ),
          ),
        ],
        const SizedBox(height: 10),
        ClipRRect(
          borderRadius: BorderRadius.circular(3),
          child: LinearProgressIndicator(
            value: data.tone == WidgetTone.good
                ? 0.92
                : data.tone == WidgetTone.bad
                    ? 0.35
                    : 0.65,
            minHeight: 3,
            backgroundColor: AppTheme.bgSurface,
            valueColor: AlwaysStoppedAnimation<Color>(_accent),
          ),
        ),
      ],
    );
  }

  Widget _deltaChip(int delta) {
    final up = delta > 0;
    // Rising is not automatically good — the server said which it is.
    final color = data.tone == WidgetTone.good ? AppTheme.accent : AppTheme.warning;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            up ? Icons.trending_up_rounded : Icons.trending_down_rounded,
            size: 13,
            color: color,
          ),
          const SizedBox(width: 4),
          Text(
            '${delta.abs()}%',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: color,
            ),
          ),
        ],
      ),
    );
  }

  // ── KPI card (matches Ooratchi Kural enterprise KPI layout) ───────────────

  Widget _kpi() => _counter();

  // ── Bar chart ──────────────────────────────────────────────────────────────

  Widget _barChart() {
    if (data.series.isEmpty) return _noData();
    final series = data.series.take(8).toList();
    final max = series.map((s) => s.value).reduce(math.max);
    final safeMax = max <= 0 ? 1.0 : max;

    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: BarChart(
        BarChartData(
          alignment: BarChartAlignment.spaceAround,
          maxY: safeMax * 1.18,
          gridData: FlGridData(
            show: true,
            drawVerticalLine: false,
            horizontalInterval: safeMax / 2,
            getDrawingHorizontalLine: (_) =>
                FlLine(color: AppTheme.stroke, strokeWidth: 1),
          ),
          borderData: FlBorderData(show: false),
          titlesData: FlTitlesData(
            leftTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
            bottomTitles: AxisTitles(
              sideTitles: SideTitles(
                showTitles: true,
                reservedSize: 30,
                getTitlesWidget: (value, meta) {
                  final i = value.toInt();
                  if (i < 0 || i >= series.length) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.only(top: 7),
                    child: Text(
                      _shortLabel(series[i].label),
                      style: TextStyle(fontSize: 10, color: AppTheme.textMuted),
                    ),
                  );
                },
              ),
            ),
          ),
          barTouchData: BarTouchData(
            touchTooltipData: BarTouchTooltipData(
              getTooltipColor: (_) => AppTheme.textPrimary,
              tooltipRoundedRadius: 8,
              getTooltipItem: (group, _, rod, __) => BarTooltipItem(
                '${series[group.x].label}\n',
                const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w500,
                ),
                children: [
                  TextSpan(
                    text: NumberFormat.decimalPattern('en_IN')
                        .format(rod.toY.round()),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
            ),
          ),
          barGroups: [
            for (var i = 0; i < series.length; i++)
              BarChartGroupData(
                x: i,
                barRods: [
                  BarChartRodData(
                    toY: series[i].value,
                    width: 18,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(6),
                    ),
                    gradient: LinearGradient(
                      begin: Alignment.bottomCenter,
                      end: Alignment.topCenter,
                      colors: [
                        _accent.withValues(alpha: 0.55),
                        _accent,
                      ],
                    ),
                    backDrawRodData: BackgroundBarChartRodData(
                      show: true,
                      toY: safeMax * 1.18,
                      color: AppTheme.bgSurface,
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  // ── Trend line ─────────────────────────────────────────────────────────────

  Widget _trendChart() {
    final series = data.series;
    if (series.isEmpty) return _noData();
    final max = series.map((s) => s.value).reduce(math.max);
    final safeMax = max <= 0 ? 1.0 : max;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (data.value != null)
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                _formattedValue,
                style: TextStyle(
                  fontSize: 24,
                  height: 1,
                  letterSpacing: -0.5,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.textPrimary,
                ),
              ),
              if (data.delta != null && data.delta != 0) ...[
                const SizedBox(width: 8),
                Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: _deltaChip(data.delta!),
                ),
              ],
              const Spacer(),
              if (data.caption != null)
                Flexible(
                  child: Text(
                    data.caption!,
                    textAlign: TextAlign.right,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 11, color: AppTheme.textMuted),
                  ),
                ),
            ],
          ),
        const SizedBox(height: 12),
        if (max <= 0)
          _noData()
        else
          Expanded(
            child: LineChart(
            LineChartData(
              minY: 0,
              maxY: safeMax * 1.25,
              gridData: FlGridData(
                show: true,
                drawVerticalLine: false,
                horizontalInterval: safeMax / 2,
                getDrawingHorizontalLine: (_) =>
                    FlLine(color: AppTheme.stroke, strokeWidth: 1),
              ),
              borderData: FlBorderData(show: false),
              titlesData: const FlTitlesData(show: false),
              lineTouchData: LineTouchData(
                touchTooltipData: LineTouchTooltipData(
                  getTooltipColor: (_) => AppTheme.textPrimary,
                  tooltipRoundedRadius: 8,
                  getTooltipItems: (spots) => spots.map((s) {
                    final label = series[s.x.toInt()].label;
                    return LineTooltipItem(
                      '${_shortLabel(label)}\n',
                      const TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: FontWeight.w500,
                      ),
                      children: [
                        TextSpan(
                          text: s.y.round().toString(),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    );
                  }).toList(),
                ),
                getTouchedSpotIndicator: (bar, indexes) => indexes
                    .map(
                      (_) => TouchedSpotIndicatorData(
                        FlLine(color: _accent.withValues(alpha: 0.4), strokeWidth: 1),
                        FlDotData(
                          getDotPainter: (s, p, b, i) => FlDotCirclePainter(
                            radius: 4,
                            color: _accent,
                            strokeWidth: 2,
                            strokeColor: Colors.white,
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
              lineBarsData: [
                LineChartBarData(
                  spots: [
                    for (var i = 0; i < series.length; i++)
                      FlSpot(i.toDouble(), series[i].value),
                  ],
                  isCurved: true,
                  curveSmoothness: 0.28,
                  preventCurveOverShooting: true,
                  barWidth: 2.6,
                  isStrokeCapRound: true,
                  gradient: LinearGradient(
                    colors: [_accent.withValues(alpha: 0.75), _accent],
                  ),
                  dotData: const FlDotData(show: false),
                  belowBarData: BarAreaData(
                    show: true,
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        _accent.withValues(alpha: 0.26),
                        _accent.withValues(alpha: 0.01),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  // ── Pie ────────────────────────────────────────────────────────────────────

  Widget _pieChart() {
    if (data.series.isEmpty) return _noData();
    final total = data.series.fold<double>(0, (n, s) => n + s.value);
    if (total <= 0) return _noData();
    final shown = data.series.take(6).toList();

    return LayoutBuilder(
      builder: (context, constraints) {
        final compact = constraints.maxWidth < 300;
        final ringSize = compact ? 86.0 : 116.0;
        return Row(
          children: [
            SizedBox(
              width: ringSize,
              height: ringSize,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  PieChart(
                    PieChartData(
                      sectionsSpace: 2,
                      centerSpaceRadius: compact ? 24 : 34,
                      startDegreeOffset: -90,
                      sections: [
                        for (var i = 0; i < shown.length; i++)
                          PieChartSectionData(
                            value: shown[i].value,
                            color: _palette[i % _palette.length],
                            radius: compact ? 15 : 20,
                            showTitle: false,
                          ),
                      ],
                    ),
                  ),
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        NumberFormat.compact(locale: 'en_IN').format(total.round()),
                        style: TextStyle(
                          fontSize: compact ? 13 : 15,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.textPrimary,
                          height: 1.0,
                        ),
                      ),
                      Text(
                        'TOTAL',
                        style: TextStyle(
                          fontSize: compact ? 7.5 : 8.5,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.6,
                          color: AppTheme.textMuted,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            SizedBox(width: compact ? 10 : 16),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var i = 0; i < shown.length; i++)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Row(
                        children: [
                          Container(
                            width: 9,
                            height: 9,
                            decoration: BoxDecoration(
                              color: _palette[i % _palette.length],
                              borderRadius: BorderRadius.circular(3),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              shown[i].label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: compact ? 11 : 12,
                                color: AppTheme.textSecondary,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            '${((shown[i].value / total) * 100).round()}%',
                            style: TextStyle(
                              fontSize: compact ? 11 : 12,
                              fontWeight: FontWeight.w700,
                              color: AppTheme.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  // ── Table ──────────────────────────────────────────────────────────────────

  Widget _table() {
    if (data.rows.isEmpty) return _noData();
    final cols =
        data.columns.isNotEmpty ? data.columns : data.rows.first.keys.toList();

    return LayoutBuilder(
      builder: (context, constraints) {
        final needsHScroll = cols.length >= 3 && constraints.maxWidth < 380;
        final tableContent = SizedBox(
          width: needsHScroll ? 420 : constraints.maxWidth,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(
                  children: [
                    for (final c in cols)
                      Expanded(
                        flex: c == cols.first ? 2 : 1,
                        child: Text(
                          c.toUpperCase(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          textAlign: c == cols.last && cols.length > 1
                              ? TextAlign.right
                              : null,
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.6,
                            color: AppTheme.textMuted,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              for (var i = 0; i < data.rows.take(8).length; i++)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
                  decoration: BoxDecoration(
                    color: i.isEven
                        ? AppTheme.bgSurface.withValues(alpha: 0.6)
                        : null,
                    borderRadius: BorderRadius.circular(7),
                  ),
                  child: Row(
                    children: [
                      for (final c in cols)
                        Expanded(
                          flex: c == cols.first ? 2 : 1,
                          child: (c == 'Status' || c == 'Priority')
                              ? Align(
                                  alignment: c == cols.last && cols.length > 1
                                      ? Alignment.centerRight
                                      : Alignment.centerLeft,
                                  child: _statusPill(_cell(data.rows[i][c])),
                                )
                              : Text(
                                  _cell(data.rows[i][c]),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  textAlign: c == cols.last && cols.length > 1
                                      ? TextAlign.right
                                      : null,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: c == cols.first
                                        ? FontWeight.w600
                                        : FontWeight.w400,
                                    color: c == cols.first
                                        ? AppTheme.textPrimary
                                        : AppTheme.textSecondary,
                                  ),
                                ),
                        ),
                    ],
                  ),
                ),
            ],
          ),
        );
        return SingleChildScrollView(
          child: needsHScroll
              ? SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: tableContent,
                )
              : tableContent,
        );
      },
    );
  }

  Widget _statusPill(String text) {
    final lower = text.toLowerCase();
    final color = (lower.contains('healthy') ||
            lower.contains('normal') ||
            lower.contains('approved') ||
            lower.contains('resolved') ||
            lower.contains('low'))
        ? AppTheme.accent
        : (lower.contains('overdue') ||
                lower.contains('attention') ||
                lower.contains('high') ||
                lower.contains('critical') ||
                lower.contains('breached'))
            ? AppTheme.error
            : AppTheme.warning;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }

  /// Timestamps arrive as ISO strings; showing one raw in a table is unreadable.
  String _cell(dynamic v) {
    if (v == null) return '—';
    final s = v.toString();
    final asDate = DateTime.tryParse(s);
    if (asDate != null && s.contains('T')) {
      return DateFormat('d MMM, h:mm a').format(asDate.toLocal());
    }
    return s;
  }

  // ── Map ────────────────────────────────────────────────────────────────────

  Widget _map() {
    if (data.points.isEmpty) return _noData();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Expanded(
          child: ClipRRect(
            borderRadius: BorderRadius.circular(AppTheme.radiusMd),
            child: Container(
              width: double.infinity,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [
                    AppTheme.bgSurface,
                    AppTheme.primary.withValues(alpha: 0.05),
                  ],
                ),
              ),
              child: TweenAnimationBuilder<double>(
                duration: const Duration(milliseconds: 550),
                curve: Curves.easeOut,
                tween: Tween(begin: 0, end: 1),
                builder: (context, t, _) => CustomPaint(
                  painter: _ScatterPainter(
                    points: data.points,
                    grid: AppTheme.stroke,
                    progress: t,
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 10),
        // Wraps rather than a Row: three legend chips and a caption do not fit
        // across a single-column panel on a narrow window, and a legend that
        // overflows is worse than one that takes a second line.
        Wrap(
          spacing: 12,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            _legendDot(AppTheme.error, 'Needs attention'),
            _legendDot(AppTheme.warning, 'Watch'),
            _legendDot(AppTheme.accent, 'OK'),
            Text(
              data.caption ?? '${data.points.length} located',
              style: TextStyle(fontSize: 11, color: AppTheme.textMuted),
            ),
          ],
        ),
      ],
    );
  }

  Widget _legendDot(Color c, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(
            color: c,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(color: c.withValues(alpha: 0.4), blurRadius: 5),
            ],
          ),
        ),
        const SizedBox(width: 5),
        Text(label, style: TextStyle(fontSize: 10.5, color: AppTheme.textMuted)),
      ],
    );
  }

  Widget _noData() {
    return Row(
      children: [
        Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            color: AppTheme.bgSurface,
            borderRadius: BorderRadius.circular(9),
          ),
          child: Icon(Icons.inbox_rounded, size: 15, color: AppTheme.textMuted),
        ),
        const SizedBox(width: 10),
        Text(
          'Nothing recorded yet',
          style: TextStyle(fontSize: 12.5, color: AppTheme.textMuted),
        ),
      ],
    );
  }

  /// Axis labels have to fit under a bar. `2026-08-04` becomes `4 Aug`, and a
  /// long category is truncated rather than overlapping its neighbour.
  static String _shortLabel(String raw) {
    final asDate = DateTime.tryParse(raw);
    if (asDate != null) return DateFormat('d MMM').format(asDate);
    return raw.length <= 9 ? raw : '${raw.substring(0, 8)}…';
  }

  static IconData _iconFor(String source) => switch (source) {
        'complaints' => Icons.report_problem_rounded,
        'sla' => Icons.verified_rounded,
        'revenue' || 'property_tax' => Icons.currency_rupee_rounded,
        'licences' || 'trade_licences' => Icons.storefront_rounded,
        'permits' || 'building_permits' => Icons.home_work_rounded,
        'certificates' => Icons.workspace_premium_rounded,
        'vital_events' => Icons.menu_book_rounded,
        'solid_waste' => Icons.delete_outline_rounded,
        'water_supply' => Icons.water_drop_rounded,
        'street_lights' => Icons.lightbulb_outline_rounded,
        'tenders' => Icons.gavel_rounded,
        'contractors' => Icons.engineering_rounded,
        'inspections' => Icons.checklist_rtl_rounded,
        'platform' => Icons.hub_rounded,
        'audit' => Icons.history_rounded,
        'reports' => Icons.insights_rounded,
        _ => Icons.dashboard_rounded,
      };
}

// ── Painters ─────────────────────────────────────────────────────────────────

/// Plots points in their own lat/lng space, with a margin so markers near the
/// edge are not clipped. Each marker gets a soft halo so a dense cluster reads
/// as density rather than as one blob.
class _ScatterPainter extends CustomPainter {
  _ScatterPainter({
    required this.points,
    required this.grid,
    this.progress = 1,
  });

  final List<MapPoint> points;
  final Color grid;
  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    if (points.isEmpty) return;

    final gridPaint = Paint()
      ..color = grid.withValues(alpha: 0.7)
      ..strokeWidth = 1;
    for (var i = 1; i < 6; i++) {
      final x = size.width * (i / 6);
      final y = size.height * (i / 6);
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }

    var minLat = points.first.lat, maxLat = points.first.lat;
    var minLng = points.first.lng, maxLng = points.first.lng;
    for (final p in points) {
      minLat = math.min(minLat, p.lat);
      maxLat = math.max(maxLat, p.lat);
      minLng = math.min(minLng, p.lng);
      maxLng = math.max(maxLng, p.lng);
    }
    // Several points at the same spot would give a zero span.
    if ((maxLat - minLat).abs() < 0.001) {
      minLat -= 0.01;
      maxLat += 0.01;
    }
    if ((maxLng - minLng).abs() < 0.001) {
      minLng -= 0.01;
      maxLng += 0.01;
    }

    const margin = 16.0;
    final w = size.width - margin * 2;
    final h = size.height - margin * 2;

    Color toneColor(WidgetTone t) => switch (t) {
          WidgetTone.bad => AppTheme.error,
          WidgetTone.warn => AppTheme.warning,
          WidgetTone.good => AppTheme.accent,
          WidgetTone.neutral => AppTheme.primary,
        };

    // Draw the calm ones first so problems sit on top rather than under.
    final ordered = [...points]..sort((a, b) => a.tone.index.compareTo(b.tone.index));
    for (final p in ordered) {
      final x = margin + ((p.lng - minLng) / (maxLng - minLng)) * w;
      final y = margin + (1 - (p.lat - minLat) / (maxLat - minLat)) * h;
      final c = toneColor(p.tone);
      final r = 3.2 * progress;
      canvas.drawCircle(
        Offset(x, y),
        r * 2.6,
        Paint()
          ..color = c.withValues(alpha: 0.16)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
      );
      canvas.drawCircle(Offset(x, y), r, Paint()..color = c);
      canvas.drawCircle(
        Offset(x, y),
        r,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.2
          ..color = Colors.white.withValues(alpha: 0.9),
      );
    }
  }

  @override
  bool shouldRepaint(covariant _ScatterPainter old) =>
      old.points != points || old.progress != progress;
}
