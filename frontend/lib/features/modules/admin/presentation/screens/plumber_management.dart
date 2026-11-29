import 'package:flutter/material.dart';

import 'package:makkal_kural/features/modules/field_ops/plumber/presentation/screens/plumber_admin_management_screen.dart';

class SuperAdminPlumberManagement extends StatelessWidget {
  const SuperAdminPlumberManagement({super.key});

  @override
  Widget build(BuildContext context) {
    return const PlumberAdminManagementScreen(forSuperAdmin: true);
  }
}
