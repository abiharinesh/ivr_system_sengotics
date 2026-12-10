import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:makkal_kural/core/customization/admin_customization_provider.dart';
import 'package:makkal_kural/core/customization/dynamic_theme_builder.dart';

class AppTheme {
  static const double spaceXs = 8;
  static const double spaceSm = 12;
  static const double spaceMd = 16;
  static const double spaceLg = 20;
  static const double spaceXl = 24;

  static const double radiusSm = 8;
  static const double radiusMd = 12;
  static const double radiusLg = 16;
  static const double radiusXl = 20;
  static const Duration durationFast = Duration(milliseconds: 140);
  static const Duration durationNormal = Duration(milliseconds: 220);

  static List<String> _fontFallback() {
    final tamil = GoogleFonts.notoSansTamil().fontFamily;
    return [
      if (tamil != null) tamil,
      'Noto Sans Tamil',
      'Noto Sans',
      'sans-serif',
    ];
  }

  static TextStyle _inter({
    double? fontSize,
    FontWeight? fontWeight,
    Color? color,
  }) {
    return GoogleFonts.inter(
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color,
    ).copyWith(fontFamilyFallback: _fontFallback());
  }

  static TextTheme _withFontFallback(TextTheme textTheme) {
    final fallback = _fontFallback();
    TextStyle? add(TextStyle? s) => s?.copyWith(fontFamilyFallback: fallback);
    return textTheme.copyWith(
      displayLarge: add(textTheme.displayLarge),
      displayMedium: add(textTheme.displayMedium),
      displaySmall: add(textTheme.displaySmall),
      headlineLarge: add(textTheme.headlineLarge),
      headlineMedium: add(textTheme.headlineMedium),
      headlineSmall: add(textTheme.headlineSmall),
      titleLarge: add(textTheme.titleLarge),
      titleMedium: add(textTheme.titleMedium),
      titleSmall: add(textTheme.titleSmall),
      bodyLarge: add(textTheme.bodyLarge),
      bodyMedium: add(textTheme.bodyMedium),
      bodySmall: add(textTheme.bodySmall),
      labelLarge: add(textTheme.labelLarge),
      labelMedium: add(textTheme.labelMedium),
      labelSmall: add(textTheme.labelSmall),
    );
  }

  // Brand
  static Color primary = const Color(0xFF2563EB);
  static Color primaryLight = const Color(0xFF3B82F6);
  static Color primaryDark = const Color(0xFF1D4ED8);

  // Semantic
  static Color accent = const Color(0xFF10B981);
  static const Color warning = Color(0xFFF59E0B);
  static const Color error = Color(0xFFEF4444);
  static const Color info = Color(0xFF0EA5E9);

  // Light Enterprise Palette (matches Ooratchi Kural UI specs)
  static Color bgDark = const Color(0xFFF8FAFC);
  static Color bgCard = Colors.white;
  static Color bgSurface = const Color(0xFFF1F5F9);
  static Color bgElevated = const Color(0xFFE2E8F0);
  static Color stroke = const Color(0xFFE2E8F0);
  static Color strokeStrong = const Color(0xFFCBD5E1);
  static Color textPrimary = const Color(0xFF0F172A);
  static Color textSecondary = const Color(0xFF475569);
  static Color textMuted = const Color(0xFF64748B);

  // Sidebar Palette (adapts to light/dark theme)
  static Color sidebarBg = Colors.white;
  static Color sidebarSurface = const Color(0xFFE2E8F0);
  static Color sidebarText = const Color(0xFF0F172A);
  static Color sidebarMuted = const Color(0xFF64748B);

  /// Role-specific primary accent matching the 8 Ooratchi Kural dashboards.
  static Color roleAccent(String? role, {String? branchName}) {
    switch (role) {
      case 'super_admin':
        return const Color(0xFF4338CA); // Indigo
      case 'tenant_admin':
        return const Color(0xFF0F766E); // Deep Teal
      case 'district_panchayat_officer':
        return const Color(0xFF15803D); // Forest Green
      case 'municipal_commissioner':
        final isMtp = (branchName ?? '').toLowerCase().contains('mettupalayam');
        return isMtp
            ? const Color(0xFF0E7490) // Deep Cyan (MTP-MU)
            : const Color(0xFF4338CA); // Royal Indigo (CBE-MC)
      case 'block_development_officer':
        return const Color(0xFF059669); // Emerald
      case 'executive_officer':
        return const Color(0xFF0D9488); // Teal
      case 'panchayat_admin':
      case 'panchayat_secretary':
        return const Color(0xFF16A34A); // Warm Green
      default:
        return primary;
    }
  }

  static Color get dividerColor => stroke;

  static Color statusColor(String status) {
    switch (status) {
      case 'ready':
      case 'resolved':
      case 'closed':
      case 'approved':
        return accent;
      case 'pending':
      case 'published':
      case 'field_verification':
        return warning;
      case 'failed':
      case 'rejected':
        return error;
      case 'draft':
      default:
        return textMuted;
    }
  }

  // ── Gradients ──────────────────────────────────────────────────────────
  static const LinearGradient primaryGradient = LinearGradient(
    colors: [Color(0xFF2563EB), Color(0xFF4F46E5)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient accentGradient = LinearGradient(
    colors: [Color(0xFF10B981), Color(0xFF14B8A6)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient warningGradient = LinearGradient(
    colors: [Color(0xFFF59E0B), Color(0xFFF97316)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient errorGradient = LinearGradient(
    colors: [Color(0xFFEF4444), Color(0xFFF97316)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient softCardGradient = LinearGradient(
    colors: [Color(0xFFF8FAFC), Color(0xFFF1F5F9)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static List<BoxShadow> get softShadow => [
    BoxShadow(
      color: const Color(0xFF0F172A).withValues(alpha: 0.03),
      blurRadius: 6,
      offset: const Offset(0, 2),
    ),
  ];

  // ── Theme Data ────────────────────────────────────────────────────────
  static ThemeData get lightTheme {
    final textTheme = _withFontFallback(
      GoogleFonts.interTextTheme().apply(
        bodyColor: textPrimary,
        displayColor: textPrimary,
      ),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: bgDark,
      textTheme: textTheme,
      colorScheme:       ColorScheme.light(
        primary: primary,
        secondary: accent,
        surface: bgCard,
        error: error,
        onPrimary: Colors.white,
        onSecondary: Colors.white,
        onSurface: textPrimary,
        onError: Colors.white,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: textPrimary,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: _inter(
          fontSize: 20,
          fontWeight: FontWeight.w600,
          color: textPrimary,
        ),
      ),
      cardTheme: CardThemeData(
        color: bgCard,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side:       BorderSide(color: stroke, width: 1),
        ),
        margin: EdgeInsets.zero,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ButtonStyle(
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.disabled))
              return primary.withValues(alpha: 0.45);
            if (states.contains(WidgetState.pressed)) return primaryDark;
            if (states.contains(WidgetState.hovered)) return primaryLight;
            return primary;
          }),
          foregroundColor: WidgetStateProperty.all(Colors.white),
          overlayColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed))
              return Colors.black.withValues(alpha: 0.10);
            if (states.contains(WidgetState.hovered))
              return Colors.white.withValues(alpha: 0.08);
            return null;
          }),
          elevation: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed)) return 0;
            if (states.contains(WidgetState.hovered)) return 1;
            return 0;
          }),
          animationDuration: durationFast,
          padding: WidgetStateProperty.all(
            const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          ),
          shape: WidgetStateProperty.all(
            RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
          textStyle: WidgetStateProperty.all(
            _inter(fontSize: 14, fontWeight: FontWeight.w600),
          ),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: ButtonStyle(
          backgroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.disabled))
              return primary.withValues(alpha: 0.45);
            if (states.contains(WidgetState.pressed)) return primaryDark;
            if (states.contains(WidgetState.hovered)) return primaryLight;
            return primary;
          }),
          foregroundColor: WidgetStateProperty.all(Colors.white),
          overlayColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed))
              return Colors.black.withValues(alpha: 0.10);
            if (states.contains(WidgetState.hovered))
              return Colors.white.withValues(alpha: 0.08);
            return null;
          }),
          animationDuration: durationFast,
          shape: WidgetStateProperty.all(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(radiusMd),
            ),
          ),
          textStyle: WidgetStateProperty.all(
            _inter(fontSize: 14, fontWeight: FontWeight.w600),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.disabled)) return textMuted;
            if (states.contains(WidgetState.pressed)) return primaryDark;
            if (states.contains(WidgetState.hovered)) return primary;
            return textPrimary;
          }),
          overlayColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed))
              return primary.withValues(alpha: 0.14);
            if (states.contains(WidgetState.hovered))
              return primary.withValues(alpha: 0.08);
            return null;
          }),
          side: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed) ||
                states.contains(WidgetState.hovered)) {
              return       BorderSide(color: primary, width: 1.2);
            }
            return       BorderSide(color: strokeStrong);
          }),
          animationDuration: durationFast,
          padding: WidgetStateProperty.all(
            const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
          ),
          shape: WidgetStateProperty.all(
            RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed)) return primaryDark;
            if (states.contains(WidgetState.hovered)) return primary;
            return primaryLight;
          }),
          overlayColor: WidgetStateProperty.resolveWith((states) {
            if (states.contains(WidgetState.pressed))
              return primary.withValues(alpha: 0.14);
            if (states.contains(WidgetState.hovered))
              return primary.withValues(alpha: 0.08);
            return null;
          }),
          animationDuration: durationFast,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide:       BorderSide(color: stroke),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide:       BorderSide(color: stroke),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide:       BorderSide(color: primary, width: 2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: error),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 14,
        ),
        hintStyle: _inter(color: textMuted),
        labelStyle: _inter(color: textSecondary),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: bgCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        titleTextStyle: _inter(
          fontSize: 20,
          fontWeight: FontWeight.w600,
          color: textPrimary,
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: const Color(0xFF111827),
        contentTextStyle: _inter(color: Colors.white),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        behavior: SnackBarBehavior.floating,
      ),
      dividerTheme:       DividerThemeData(color: stroke, thickness: 1),
      chipTheme: ChipThemeData(
        backgroundColor: bgSurface,
        selectedColor: primary.withValues(alpha: 0.12),
        labelStyle: _inter(color: textSecondary, fontSize: 12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      listTileTheme: ListTileThemeData(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(radiusMd),
        ),
        tileColor: Colors.transparent,
        iconColor: textSecondary,
      ),
      floatingActionButtonTheme:       FloatingActionButtonThemeData(
        backgroundColor: primary,
        foregroundColor: Colors.white,
        elevation: 4,
      ),
      drawerTheme:       DrawerThemeData(backgroundColor: bgCard),
      dataTableTheme: DataTableThemeData(
        headingRowColor: WidgetStateProperty.all(const Color(0xFFF8FAFC)),
        dataRowColor: WidgetStateProperty.all(Colors.white),
        headingTextStyle: _inter(
          color: textSecondary,
          fontWeight: FontWeight.w600,
          fontSize: 12,
        ),
        dataTextStyle: _inter(color: textPrimary, fontSize: 13),
        dividerThickness: 1,
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: bgCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      dropdownMenuTheme: DropdownMenuThemeData(
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide:       BorderSide(color: stroke),
          ),
        ),
      ),
    );
  }

  static void applyThemeSettings(AdminCustomizationSettings settings) {
    final isDark = settings.themeMode == 'dark' ||
        (settings.themeMode == 'system' &&
            WidgetsBinding.instance.platformDispatcher.platformBrightness == Brightness.dark);
    primary = settings.primaryColor;
    primaryLight = primary.withAlpha(210);
    primaryDark = primary;
    accent = settings.accentColor;

    bgDark = isDark ? const Color(0xFF0F172A) : const Color(0xFFF6F8FC);
    bgCard = isDark ? const Color(0xFF1E293B) : Colors.white;
    bgSurface = isDark ? const Color(0xFF334155) : const Color(0xFFF1F5F9);
    bgElevated = isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    stroke = isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);
    strokeStrong = isDark ? const Color(0xFF475569) : const Color(0xFFCBD5E1);
    textPrimary = isDark ? const Color(0xFFF8FAFC) : const Color(0xFF0F172A);
    textSecondary = isDark ? const Color(0xFFCBD5E1) : const Color(0xFF475569);
    textMuted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    sidebarBg = isDark ? const Color(0xFF0F172A) : Colors.white;
    sidebarSurface = isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    sidebarText = isDark ? const Color(0xFFE2E8F0) : const Color(0xFF0F172A);
    sidebarMuted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
  }

  static ThemeData buildTheme(AdminCustomizationSettings settings) {
    applyThemeSettings(settings);
    return DynamicThemeBuilder.buildTheme(settings);
  }
}