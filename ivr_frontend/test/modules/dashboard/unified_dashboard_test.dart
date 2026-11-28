import 'package:flutter_test/flutter_test.dart';
import 'package:ivr_frontend/core/models/user_model.dart';
import 'package:ivr_frontend/core/navigation/role_navigation_config.dart';

void main() {
  group('Unified Dashboard & Fail-Closed Navigation', () {
    test('denies all module screens when screens/nav is empty for non-platform user', () {
      const user = UserModel(
        id: 173,
        email: 'electrician@coimbatore.gov.in',
        role: 'electrician',
        screens: [],
        nav: [],
      );

      expect(user.canSeeScreen('complaints'), isFalse);
      expect(user.canSeeScreen('roles'), isFalse);
      expect(RoleNavigationConfig.homeRouteFrom(user.nav), '/profile');
    });

    test('renders only granted screens and checks permissions accurately', () {
      const user = UserModel(
        id: 171,
        email: 'thekkampatti.vp@coimbatore.gov.in',
        role: 'panchayat_admin',
        permissions: ['complaints.read', 'street_lights.read'],
        screens: ['home', 'complaints', 'poles'],
        nav: [
          NavScreen(
            key: 'home',
            route: '/dashboard',
            groupKey: 'OVERVIEW',
            labelEn: 'Dashboard',
            labelTa: null,
            icon: 'dashboard_rounded',
            sortOrder: 0,
          ),
          NavScreen(
            key: 'complaints',
            route: '/complaints',
            groupKey: 'CITIZEN SERVICES',
            labelEn: 'Complaints',
            labelTa: null,
            icon: 'report_problem_rounded',
            sortOrder: 1,
          ),
        ],
      );

      expect(user.canSeeScreen('complaints'), isTrue);
      expect(user.canSeeScreen('tenants'), isFalse);
      expect(user.hasPermission('complaints.read'), isTrue);
      expect(user.hasPermission('complaints.assign'), isFalse);
      expect(user.hasAnyPermission(['complaints.assign', 'street_lights.read']), isTrue);
      expect(RoleNavigationConfig.homeRouteFrom(user.nav), '/dashboard');
    });
  });
}
