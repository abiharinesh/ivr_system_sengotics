import 'package:flutter_test/flutter_test.dart';
import 'package:ivr_frontend/core/models/user_model.dart';

void main() {
  group('Module: Street Lights Frontend Permission Contract', () {
    test('gates Add/Edit/Delete pole actions on street_lights.write and street_lights.delete', () {
      const writerOnly = UserModel(
        id: 171,
        email: 'thekkampatti.vp@coimbatore.gov.in',
        role: 'panchayat_admin',
        permissions: ['street_lights.read', 'street_lights.write'],
      );

      expect(writerOnly.hasPermission('street_lights.write'), isTrue);
      expect(writerOnly.hasPermission('street_lights.delete'), isFalse);
    });
  });
}
