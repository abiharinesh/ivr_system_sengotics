import 'package:flutter/material.dart';

import 'package:ivr_frontend/features/modules/field_ops/plumber/presentation/screens/plumber_admin_management_screen.dart';

class PanchayatPlumberManagement extends StatelessWidget {
  const PanchayatPlumberManagement({super.key});

  @override
  Widget build(BuildContext context) {
    return const PlumberAdminManagementScreen(forSuperAdmin: false);
  }
}
