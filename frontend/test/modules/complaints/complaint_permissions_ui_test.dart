import 'package:flutter_test/flutter_test.dart';
import 'package:makkal_kural/core/models/user_model.dart';

void main() {
  group('Module: Complaints Frontend Permission Contract', () {
    test('read-only user cannot see assign or resolve actions', () {
      const reader = UserModel(
        id: 171,
        email: 'reader@coimbatore.gov.in',
        role: 'viewer',
        permissions: ['complaints.read'],
      );

      expect(reader.hasPermission('complaints.read'), isTrue);
      expect(reader.hasPermission('complaints.assign'), isFalse);
      expect(reader.hasAnyPermission(['complaints.write', 'complaints.resolve']), isFalse);
    });

    test('supervisor with complaints.assign and complaints.resolve sees actions', () {
      const officer = UserModel(
        id: 169,
        email: 'karamadai.union@coimbatore.gov.in',
        role: 'block_development_officer',
        permissions: ['complaints.read', 'complaints.assign', 'complaints.resolve'],
      );

      expect(officer.hasPermission('complaints.assign'), isTrue);
      expect(officer.hasAnyPermission(['complaints.write', 'complaints.resolve']), isTrue);
    });
  });
}
