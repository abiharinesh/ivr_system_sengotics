import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:makkal_kural/config/app_theme.dart';
import 'package:makkal_kural/core/api/api_client.dart';
import 'package:makkal_kural/core/models/user_model.dart';
import 'package:makkal_kural/core/navigation/screen_icons.dart';
import 'package:makkal_kural/core/widgets/app_loading_state.dart';
import 'package:makkal_kural/features/dashboard/data/dashboard_models.dart';
import 'package:makkal_kural/features/dashboard/data/dashboard_repository.dart';
import 'package:makkal_kural/features/dashboard/presentation/widgets/dashboard_widget_card.dart';

/// The landing page for every signed-in user.
///
/// What appears here is `role_dashboards` for the caller's role, computed
/// server-side. Before this, `/dashboard` served exactly two screens — one for
/// the super admin and one for everybody else — so a Municipal Commissioner
/// and a Sanitary Inspector opened the same panels. Changing somebody's
/// dashboard is now a row edit in the super admin console, not a release.
class RoleDashboardScreen extends StatefulWidget {
  const RoleDashboardScreen({super.key, this.user, this.previewRole});

  /// Used for the greeting and the branch label only; access is decided
  /// server-side from the token.
  final UserModel? user;

  /// Set when an administrator is previewing another role's dashboard.
  final String? previewRole;

  @override
  State<RoleDashboardScreen> createState() => _RoleDashboardScreenState();
}

class _RoleDashboardScreenState extends State<RoleDashboardScreen> {
  final _repo = DashboardRepository();

  RoleDashboardData _data = RoleDashboardData.empty;
  bool _loading = true;
  String? _error;
  CancelToken? _sseCancel;
  StreamSubscription<void>? _sseSub;

  @override
  void initState() {
    super.initState();
    // Stale-while-revalidate: paint cached data immediately (0ms), then
    // silently fetch live data from the server + subscribe to SSE stream.
    if (widget.previewRole == null) {
      final cached = ApiClient.instance.getCached('/api/dashboard');
      if (cached is Map) {
        _data = RoleDashboardData.fromJson(Map<String, dynamic>.from(cached));
        _loading = false;
      }
      final cancel = CancelToken();
      _sseCancel = cancel;
      _sseSub = _repo.liveUpdates(cancel).listen((_) {
        if (mounted && !_loading) {
          _load(forceRefresh: true, silent: true);
        }
      });
    }
    _load(forceRefresh: true, silent: !_data.isEmpty);
  }

  @override
  void dispose() {
    _sseSub?.cancel();
    _sseCancel?.cancel();
    super.dispose();
  }

  @override
  void didUpdateWidget(RoleDashboardScreen old) {
    super.didUpdateWidget(old);
    if (widget.previewRole != old.previewRole) {
      _load(forceRefresh: true);
    }
  }

  Future<void> _load({bool forceRefresh = false, bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final d = widget.previewRole == null
          ? await _repo.mine(forceRefresh: forceRefresh)
          : await _repo.preview(widget.previewRole!);
      if (!mounted) return;
      setState(() {
        _data = d;
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        if (_data.isEmpty) _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.bgDark,
      body: RefreshIndicator(
        onRefresh: () => _load(forceRefresh: true),
        child: _body(),
      ),
    );
  }

  Widget _body() {
    if (_loading && _data.isEmpty) {
      return const Padding(
        padding: EdgeInsets.all(20),
        child: AppLoadingState(
          style: AppLoadingStyle.dashboard,
          message: 'Loading dashboard...',
        ),
      );
    }
    if (_error != null && _data.isEmpty) return _errorState();

    final moduleNav = (widget.user?.nav ?? const [])
        .where((s) => s.route != '/dashboard')
        .toList();
    if (_data.isEmpty && moduleNav.isEmpty) return _emptyState();

    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(child: _greeting()),
        if (!_data.isEmpty)
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
            sliver: SliverLayoutBuilder(
              builder: (context, constraints) {
                final width = constraints.crossAxisExtent;
                final columns = width < 600
                    ? 1
                    : width < 920
                        ? 2
                        : 4;
                return SliverToBoxAdapter(
                  child: _grid(columns, width),
                );
              },
            ),
          ),
        if (moduleNav.isNotEmpty)
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            sliver: SliverToBoxAdapter(child: _modulesGrid(moduleNav)),
          ),
      ],
    );
  }

  Widget _modulesGrid(List<dynamic> screens) {
    final roleAccent = AppTheme.roleAccent(
      widget.user?.role,
      branchName: widget.user?.orgUnitName,
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Your Modules',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: AppTheme.textPrimary,
          ),
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, constraints) {
            final maxW = constraints.maxWidth;
            final cardW = maxW < 340
                ? maxW
                : maxW < 560
                    ? (maxW - 10) / 2
                    : 224.0;
            return Wrap(
              spacing: maxW < 560 ? 10 : 12,
              runSpacing: maxW < 560 ? 10 : 12,
              children: [
                for (final s in screens)
                  InkWell(
                    onTap: () => context.go(s.route),
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      width: cardW,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppTheme.bgCard,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppTheme.stroke),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: roleAccent.withValues(alpha: 0.10),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Icon(
                              screenIcon(s.icon),
                              size: 17,
                              color: roleAccent,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  s.labelEn,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: AppTheme.textPrimary,
                                  ),
                                ),
                                Text(
                                  s.groupKey,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 10,
                                    color: AppTheme.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (maxW >= 560)
                            Icon(
                              Icons.arrow_forward_rounded,
                              size: 15,
                              color: AppTheme.textMuted,
                            ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _grid(int columns, double width) {
    const gap = 14.0;
    final cellWidth = (width - gap * (columns - 1)) / columns;
    final roleAccent = AppTheme.roleAccent(
      widget.user?.role,
      branchName: widget.user?.orgUnitName,
    );

    return Wrap(
      spacing: gap,
      runSpacing: gap,
      children: [
        for (final w in _data.widgets)
          RepaintBoundary(
            child: SizedBox(
              width: _spanWidth(w, columns, cellWidth, gap),
              height: _heightFor(w),
              child: DashboardWidgetCard(
                data: w,
                accentColor: roleAccent,
                onOpen: (route) => context.go(route),
              ),
            ),
          ),
      ],
    );
  }

  /// A panel never claims more columns than the grid has.
  double _spanWidth(
    DashboardWidgetData w,
    int columns,
    double cellWidth,
    double gap,
  ) {
    final span = w.columnSpan.clamp(1, columns);
    return cellWidth * span + gap * (span - 1);
  }

  /// Charts, maps and tables need vertical room; a counter does not.
  ///
  /// A bar chart carries axis labels and a trend line carries its own headline
  /// figure above the plot, so the two want different heights even though both
  /// arrive as `bar_chart`.
  double _heightFor(DashboardWidgetData w) => switch (w.widgetType) {
        'map' => 300,
        'table' => 300,
        'bar_chart' => 256,
        'pie_chart' => 256,
        'kpi' => 148,
        _ => 148,
      };

  // ── Chrome ─────────────────────────────────────────────────────────────────

  String get _greetingWord {
    final h = DateTime.now().hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  String _headerTitle(UserModel? u) {
    if (widget.previewRole != null) {
      return 'Previewing ${_pretty(widget.previewRole!)}';
    }
    switch (u?.role) {
      case 'super_admin':
        return 'Platform Operator — Super Admin';
      case 'tenant_admin':
        return 'Welcome, District Collector — Coimbatore';
      case 'district_panchayat_officer':
        return 'Coimbatore District Panchayat Officer';
      case 'municipal_commissioner':
        return 'Municipal Commissioner — ${u?.orgUnitName ?? 'Municipality'}';
      case 'block_development_officer':
        return 'Block Development Officer — ${u?.orgUnitName ?? 'Panchayat Union'}';
      case 'executive_officer':
        return 'Executive Officer — ${u?.orgUnitName ?? 'Town Panchayat'}';
      case 'panchayat_admin':
      case 'panchayat_secretary':
        return 'Panchayat Admin — ${u?.orgUnitName ?? 'Village Panchayat'}';
      default:
        final name = u?.email.split('@').first.replaceAll('.', ' ') ?? '';
        return '$_greetingWord${name.isEmpty ? '' : ', $name'}';
    }
  }

  String _scopeBadge(UserModel? u) {
    if (u?.isPlatformAdmin == true) return 'Scope: All Tenants (__system__)';
    if (u?.orgUnitName != null && u!.orgUnitName!.isNotEmpty) {
      return 'Scope: ${u.orgUnitName}';
    }
    return 'Scope: Urban + Rural (Coimbatore)';
  }

  Widget _greeting() {
    final u = widget.user;
    final roleAccent = AppTheme.roleAccent(
      u?.role,
      branchName: u?.orgUnitName,
    );

    final isMobile = MediaQuery.of(context).size.width < 560;

    return Padding(
      padding: EdgeInsets.fromLTRB(isMobile ? 14 : 20, 18, isMobile ? 14 : 20, 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _headerTitle(u),
                  style: TextStyle(
                    fontSize: isMobile ? 18 : 22,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.textPrimary,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 10,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: roleAccent.withValues(alpha: 0.10),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: roleAccent.withValues(alpha: 0.25),
                        ),
                      ),
                      child: Text(
                        _scopeBadge(u),
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: roleAccent,
                        ),
                      ),
                    ),
                    if (_data.generatedAt != null)
                      Text(
                        'Synced ${DateFormat('d MMM, h:mm a').format(_data.generatedAt!.toLocal())}',
                        style: TextStyle(
                          fontSize: 12,
                          color: AppTheme.textMuted,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          if (!_data.configured)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Tooltip(
                message: 'No dashboard has been arranged for this role yet, so '
                    'it is showing the general set. Configure it in Role '
                    'management → Dashboards.',
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppTheme.warning.withValues(alpha: 0.10),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: AppTheme.warning.withValues(alpha: 0.3),
                    ),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.info_outline_rounded,
                          size: 14, color: AppTheme.warning),
                      SizedBox(width: 6),
                      Text(
                        'Default layout',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: AppTheme.warning,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          OutlinedButton.icon(
            onPressed: _loading ? null : () => _load(forceRefresh: true),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.textPrimary,
              backgroundColor: AppTheme.bgCard,
              side: BorderSide(color: AppTheme.stroke),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
            icon: _loading
                ? const SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh_rounded, size: 16),
            label: const Text(
              'Reload',
              style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  Widget _errorState() {
    return ListView(
      padding: const EdgeInsets.all(32),
      children: [
        const SizedBox(height: 80),
        Icon(Icons.cloud_off_rounded, size: 44, color: AppTheme.textMuted),
        const SizedBox(height: 14),
        Text(
          'Could not load your dashboard',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: AppTheme.textPrimary,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          _error!,
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 12, color: AppTheme.textMuted),
        ),
        const SizedBox(height: 18),
        Center(
          child: FilledButton.icon(
            onPressed: _load,
            icon: const Icon(Icons.refresh_rounded, size: 18),
            label: const Text('Try again'),
          ),
        ),
      ],
    );
  }

  Widget _emptyState() {
    return ListView(
      padding: const EdgeInsets.all(32),
      children: [
        const SizedBox(height: 80),
        Icon(Icons.dashboard_customize_rounded,
            size: 44, color: AppTheme.textMuted),
        const SizedBox(height: 14),
        Text(
          'No panels are configured for ${_pretty(_data.role)}',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: AppTheme.textPrimary,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'A super admin can arrange this role\'s dashboard under '
          'Role management → Dashboards.',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 12.5, height: 1.4, color: AppTheme.textMuted),
        ),
      ],
    );
  }

  static String _pretty(String raw) {
    if (raw.isEmpty) return raw;
    final s = raw.replaceAll('_', ' ');
    return s[0].toUpperCase() + s.substring(1);
  }
}
