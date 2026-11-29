import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:makkal_kural/core/models/user_model.dart';
import 'package:makkal_kural/features/auth/bloc/auth_bloc.dart';
import 'package:makkal_kural/features/auth/bloc/auth_state.dart';

extension PermissionContext on BuildContext {
  UserModel? get currentUserOrNull {
    final state = read<AuthBloc>().state;
    return state is Authenticated ? state.user : null;
  }

  bool hasPermission(String code) =>
      currentUserOrNull?.hasPermission(code) ?? false;

  bool hasAnyPermission(Iterable<String> codes) =>
      currentUserOrNull?.hasAnyPermission(codes) ?? false;
}
