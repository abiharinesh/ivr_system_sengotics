import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:geolocator/geolocator.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart' as gmap;
import 'package:ivr_frontend/config/app_theme.dart';
import 'package:ivr_frontend/core/auth/permission_helper.dart';
import 'package:ivr_frontend/core/widgets/app_loading_state.dart';
import 'package:ivr_frontend/core/env_maps_loader.dart';
import 'package:ivr_frontend/core/widgets/empty_state.dart';
import 'package:ivr_frontend/core/widgets/list_screen_shell.dart';
import 'package:ivr_frontend/features/modules/branch_ops/bloc/pole_bloc.dart';
import 'package:ivr_frontend/core/models/pole_model.dart';


class PoleManagement extends StatefulWidget {
  const PoleManagement({super.key});

  @override
  State<PoleManagement> createState() => _PoleManagementState();
}

class _PoleManagementState extends State<PoleManagement> {
  int? _selectedPoleId;
  gmap.GoogleMapController? _mapController;

  // Quick Add form parameters
  final _quickPoleNumC = TextEditingController();
  final _quickKeypadC = TextEditingController();
  final _quickLatC = TextEditingController();
  final _quickLngC = TextEditingController();
  final _quickLandmarksC = TextEditingController();
  bool _showQuickAddOverlay = false;
  gmap.LatLng? _quickTappedLocation;

  @override
  void dispose() {
    _quickPoleNumC.dispose();
    _quickKeypadC.dispose();
    _quickLatC.dispose();
    _quickLngC.dispose();
    _quickLandmarksC.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<PoleBloc, PoleState>(
      listener: (context, state) {
        if (state is PoleActionSuccess) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.message),
              backgroundColor: AppTheme.accent,
            ),
          );
        }
        if (state is PoleError) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.message),
              backgroundColor: AppTheme.error,
            ),
          );
        }
      },
      builder: (context, state) {
        final isLoading = state is PoleLoading;
        if (state is PoleLoaded || isLoading) {
          final poles = state is PoleLoaded ? state.poles : const <PoleModel>[];
          if (poles.isEmpty && !isLoading) {
            return EmptyState(
              icon: Icons.electrical_services_rounded,
              title: 'No Poles',
              subtitle: 'Add electric poles to track complaints',
              action: context.hasPermission('street_lights.write')
                  ? ElevatedButton.icon(
                      onPressed: () => _showCreateDialog(context),
                      icon: const Icon(Icons.add),
                      label: const Text('Add Pole'),
                    )
                  : null,
            );
          }
          return _buildList(context, poles, isLoading: isLoading);
        }
        return const SizedBox.shrink();
      },
    );
  }

  Widget _buildList(BuildContext context, List<PoleModel> poles, {bool isLoading = false}) {
    return ListScreenShell(
      title: 'Pole Management',
      subtitle: 'Track electric pole inventory and issue counts',
      countLabel: isLoading ? 'Loading...' : '${poles.length} pole(s)',
      action: context.hasPermission('street_lights.write')
          ? ElevatedButton.icon(
              onPressed: isLoading ? null : () => _showCreateDialog(context),
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Add Pole'),
            )
          : const SizedBox.shrink(),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth > 950;
          final hPad = constraints.maxWidth < 400 ? 12.0 : 24.0;

          if (isLoading) {
            if (isWide) {
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(
                    width: 420,
                    child: AppLoadingState(
                      message: 'Loading poles...',
                      style: AppLoadingStyle.list,
                    ),
                  ),
                  VerticalDivider(width: 1, color: AppTheme.stroke, thickness: 1),
                  Expanded(
                    child: Container(
                      color: AppTheme.bgSurface,
                      child: const Center(
                        child: AppLoadingState(
                          message: 'Loading map...',
                          style: AppLoadingStyle.list,
                        ),
                      ),
                    ),
                  ),
                ],
              );
            }
            return const AppLoadingState(
              message: 'Loading poles...',
              style: AppLoadingStyle.list,
            );
          }

          final markers = <gmap.Marker>{};
          gmap.LatLng? initialCenter;

          for (final pole in poles) {
            if (pole.latitude != null && pole.longitude != null) {
              final pos = gmap.LatLng(pole.latitude!, pole.longitude!);
              initialCenter ??= pos;

              final color = pole.complaintsCount > 0
                  ? gmap.BitmapDescriptor.hueOrange
                  : gmap.BitmapDescriptor.hueGreen;

              final isSelected = pole.id == _selectedPoleId;
              final markerId = gmap.MarkerId('pole_${pole.id}');
              final icon = gmap.BitmapDescriptor.defaultMarkerWithHue(
                isSelected ? gmap.BitmapDescriptor.hueBlue : color,
              );
              final infoWindow = gmap.InfoWindow(
                title: pole.poleNumber ?? 'Pole #${pole.id}',
                snippet: '${pole.complaintsCount} active complaints',
              );
              final onTap = () {
                setState(() {
                  _selectedPoleId = pole.id;
                });
              };

              if (googleMapsMarkerType == gmap.GoogleMapMarkerType.advancedMarker) {
                markers.add(
                  gmap.AdvancedMarker(
                    markerId: markerId,
                    position: pos,
                    icon: icon,
                    infoWindow: infoWindow,
                    onTap: onTap,
                  ),
                );
              } else {
                markers.add(
                  gmap.Marker(
                    markerId: markerId,
                    position: pos,
                    icon: icon,
                    infoWindow: infoWindow,
                    onTap: onTap,
                  ),
                );
              }
            }
          }

          if (_quickTappedLocation != null) {
            const markerId = gmap.MarkerId('quick_tapped_loc');
            final pos = _quickTappedLocation!;
            final icon = gmap.BitmapDescriptor.defaultMarkerWithHue(gmap.BitmapDescriptor.hueCyan);
            const infoWindow = gmap.InfoWindow(
              title: 'New Pole Location',
              snippet: 'Fill in details in the form to save',
            );

            if (googleMapsMarkerType == gmap.GoogleMapMarkerType.advancedMarker) {
              markers.add(
                gmap.AdvancedMarker(
                  markerId: markerId,
                  position: pos,
                  icon: icon,
                  infoWindow: infoWindow,
                ),
              );
            } else {
              markers.add(
                gmap.Marker(
                  markerId: markerId,
                  position: pos,
                  icon: icon,
                  infoWindow: infoWindow,
                ),
              );
            }
          }

          final mapUnavailableOnWeb = kIsWeb && !isMapsJsReady;

          if (isWide) {
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: 420,
                  child: ListView.builder(
                    padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 8),
                    itemCount: poles.length,
                    itemBuilder: (context, index) {
                      final pole = poles[index];
                      final isSelected = pole.id == _selectedPoleId;
                      return GestureDetector(
                        onTap: () {
                          setState(() {
                            _selectedPoleId = pole.id;
                          });
                          if (pole.latitude != null && pole.longitude != null && _mapController != null) {
                            _mapController!.animateCamera(
                              gmap.CameraUpdate.newLatLngZoom(
                                gmap.LatLng(pole.latitude!, pole.longitude!),
                                17.0,
                              ),
                            );
                          }
                        },
                        child: Container(
                          decoration: isSelected
                              ? BoxDecoration(
                                  border: Border.all(color: AppTheme.primary, width: 2),
                                  borderRadius: BorderRadius.circular(16),
                                )
                              : null,
                          margin: const EdgeInsets.only(bottom: 2),
                          child: _buildPoleCard(context, pole),
                        ),
                      );
                    },
                  ),
                ),
                VerticalDivider(width: 1, color: AppTheme.stroke, thickness: 1),
                Expanded(
                  child: _buildMapSection(initialCenter, markers, mapUnavailableOnWeb),
                ),
              ],
            );
          }

          // Mobile View - Stacks map at the top and pole list at the bottom
          return Column(
            children: [
              SizedBox(
                height: 280,
                child: _buildMapSection(initialCenter, markers, mapUnavailableOnWeb),
              ),
              Divider(height: 1, color: AppTheme.stroke),
              Expanded(
                child: ListView.builder(
                  padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 8),
                  itemCount: poles.length,
                  itemBuilder: (context, index) {
                    final pole = poles[index];
                    final isSelected = pole.id == _selectedPoleId;
                    return GestureDetector(
                      onTap: () {
                        setState(() {
                          _selectedPoleId = pole.id;
                        });
                        if (pole.latitude != null && pole.longitude != null && _mapController != null) {
                          _mapController!.animateCamera(
                            gmap.CameraUpdate.newLatLngZoom(
                              gmap.LatLng(pole.latitude!, pole.longitude!),
                              17.0,
                            ),
                          );
                        }
                      },
                      child: Container(
                        decoration: isSelected
                            ? BoxDecoration(
                                border: Border.all(color: AppTheme.primary, width: 2),
                                borderRadius: BorderRadius.circular(16),
                              )
                            : null,
                        margin: const EdgeInsets.only(bottom: 2),
                        child: _buildPoleCard(context, pole),
                      ),
                    );
                  },
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _buildPoleCard(BuildContext context, dynamic pole) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: AppTheme.bgCard,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.stroke, width: 1.2),
        boxShadow: AppTheme.softShadow,
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFF8B5CF6), Color(0xFFA855F7)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(12),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF8B5CF6).withValues(alpha: 0.2),
                          blurRadius: 8,
                          offset: const Offset(0, 3),
                        )
                      ],
                    ),
                    child: const Icon(
                      Icons.electrical_services_rounded,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          pole.poleNumber ?? '(No pole number)',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            Material(
                              color: Colors.transparent,
                              child: InkWell(
                                onTap: () {
                                  Clipboard.setData(ClipboardData(text: '${pole.id}'));
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text('Pole ID ${pole.id} copied to clipboard'),
                                      behavior: SnackBarBehavior.floating,
                                    ),
                                  );
                                },
                                borderRadius: BorderRadius.circular(6),
                                child: Tooltip(
                                  message: 'Database ID — copy to clipboard',
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF8B5CF6).withValues(alpha: 0.08),
                                      border: Border.all(color: const Color(0xFF8B5CF6).withValues(alpha: 0.3), width: 0.8),
                                      borderRadius: BorderRadius.circular(6),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        const Icon(Icons.tag, size: 11, color: Color(0xFF8B5CF6)),
                                        const SizedBox(width: 4),
                                        Text(
                                          'ID: ${pole.id}',
                                          style: const TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: Color(0xFF8B5CF6),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            if (pole.keypadId != null)
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                decoration: BoxDecoration(
                                  color: AppTheme.bgSurface,
                                  border: Border.all(color: AppTheme.stroke, width: 0.8),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.dialpad, size: 11, color: AppTheme.textMuted),
                                    const SizedBox(width: 4),
                                    Text(
                                      'Keypad: ${pole.keypadId}',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                        color: AppTheme.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  PopupMenuButton<String>(
                    icon: Icon(Icons.more_vert, color: AppTheme.textMuted, size: 20),
                    onSelected: (action) {
                      if (action == 'edit') {
                        _showEditDialog(context, pole);
                      } else if (action == 'delete') {
                        _showDeleteDialog(context, pole.id);
                      } else if (action == 'qr') {
                        context.go('/poles/${pole.id}/qr-customizer');
                      }
                    },
                    itemBuilder: (_) {
                      final canWrite = context.hasPermission('street_lights.write');
                      final canDelete = context.hasPermission('street_lights.delete');
                      return [
                        if (canWrite) ...[
                          const PopupMenuItem(
                            value: 'edit',
                            child: Row(
                              children: [
                                Icon(Icons.edit_outlined, size: 16),
                                SizedBox(width: 8),
                                Text('Edit Details'),
                              ],
                            ),
                          ),
                          const PopupMenuItem(
                            value: 'qr',
                            child: Row(
                              children: [
                                Icon(Icons.qr_code_2_rounded, size: 16),
                                SizedBox(width: 8),
                                Text('Design QR Sticker'),
                              ],
                            ),
                          ),
                        ],
                        if (canDelete)
                          const PopupMenuItem(
                            value: 'delete',
                            child: Row(
                              children: [
                                Icon(Icons.delete_outline, size: 16, color: AppTheme.error),
                                SizedBox(width: 8),
                                Text(
                                  'Delete Pole',
                                  style: TextStyle(color: AppTheme.error),
                                ),
                              ],
                            ),
                          ),
                      ];
                    },
                  ),
                ],
              ),
              const Divider(height: 24),
              Row(
                children: [
                  Icon(Icons.location_on_rounded, size: 14, color: AppTheme.primaryLight),
                  const SizedBox(width: 6),
                  Text(
                    pole.latitude != null && pole.longitude != null
                        ? '${pole.latitude!.toStringAsFixed(6)}, ${pole.longitude!.toStringAsFixed(6)}'
                        : 'No location coordinates',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: AppTheme.textSecondary,
                    ),
                  ),
                ],
              ),
              if (pole.landmarks.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: pole.landmarks.map<Widget>(
                    (l) => Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: AppTheme.primary.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: AppTheme.primary.withValues(alpha: 0.15), width: 0.8),
                      ),
                      child: Text(
                        l,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: AppTheme.primary,
                        ),
                      ),
                    ),
                  ).toList(),
                ),
              ],
              const Divider(height: 24),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Icon(
                        Icons.report_problem_rounded,
                        size: 14,
                        color: pole.complaintsCount > 0 ? AppTheme.warning : AppTheme.textMuted,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        '${pole.complaintsCount} active complaints',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: pole.complaintsCount > 0 ? AppTheme.warning : AppTheme.textSecondary,
                        ),
                      ),
                    ],
                  ),
                  Text(
                    'Last updated: Just now',
                    style: TextStyle(
                      fontSize: 11,
                      color: AppTheme.textMuted,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMapSection(
    gmap.LatLng? initialCenter,
    Set<gmap.Marker> markers,
    bool mapUnavailableOnWeb,
  ) {
    return Stack(
      children: [
        Positioned.fill(
          child: mapUnavailableOnWeb
              ? Container(
                  color: AppTheme.bgSurface,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.all(24),
                  child: Text(
                    mapsWebUnavailableMessage,
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppTheme.textSecondary),
                  ),
                )
              : gmap.GoogleMap(
                  mapId: googleMapsMapId,
                  markerType: googleMapsMarkerType,
                  initialCameraPosition: gmap.CameraPosition(
                    target: initialCenter ?? const gmap.LatLng(12.9716, 77.5946),
                    zoom: initialCenter == null ? 5.0 : 16.0,
                  ),
                  onMapCreated: (controller) {
                    _mapController = controller;
                  },
                  markers: markers,
                  onTap: (point) {
                    setState(() {
                      _quickTappedLocation = point;
                      _quickLatC.text = point.latitude.toStringAsFixed(6);
                      _quickLngC.text = point.longitude.toStringAsFixed(6);
                      _showQuickAddOverlay = true;
                    });
                    if (_mapController != null) {
                      _mapController!.animateCamera(
                        gmap.CameraUpdate.newLatLng(point),
                      );
                    }
                  },
                  myLocationButtonEnabled: false,
                  zoomControlsEnabled: true,
                ),
        ),
        if (!_showQuickAddOverlay)
          Positioned(
            top: 16,
            right: 16,
            child: FloatingActionButton.extended(
              onPressed: () {
                setState(() {
                  _showQuickAddOverlay = true;
                });
              },
              icon: const Icon(Icons.add_location_alt_rounded),
              label: const Text('Quick Add Pole'),
              backgroundColor: AppTheme.primary,
            ),
          ),
        if (_showQuickAddOverlay)
          Positioned(
            top: 16,
            right: 16,
            bottom: 16,
            child: Container(
              width: 300,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppTheme.bgCard,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.stroke, width: 1.5),
                boxShadow: AppTheme.softShadow,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Quick Add Pole',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textPrimary,
                          ),
                        ),
                        IconButton(
                          icon: const Icon(Icons.close, size: 20),
                          onPressed: () {
                            setState(() {
                              _showQuickAddOverlay = false;
                              _quickTappedLocation = null;
                            });
                          },
                        ),
                      ],
                    ),
                    const Divider(),
                    const SizedBox(height: 8),
                    Text(
                      'Tip: Tap anywhere on the map to set coordinate fields automatically.',
                      style: TextStyle(
                        fontSize: 11,
                        color: AppTheme.textMuted,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _quickPoleNumC,
                      decoration: const InputDecoration(
                        labelText: 'Pole Number',
                        hintText: 'e.g. PL-102',
                      ),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _quickKeypadC,
                      decoration: const InputDecoration(
                        labelText: 'Keypad ID',
                        hintText: 'e.g. 5',
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextFormField(
                            controller: _quickLatC,
                            decoration: const InputDecoration(
                              labelText: 'Lat',
                            ),
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextFormField(
                            controller: _quickLngC,
                            decoration: const InputDecoration(
                              labelText: 'Lng',
                            ),
                            keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _quickLandmarksC,
                      decoration: const InputDecoration(
                        labelText: 'Landmarks (comma-sep)',
                        hintText: 'e.g. near school',
                      ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () {
                          if (_quickPoleNumC.text.isEmpty) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Please enter a pole number')),
                            );
                            return;
                          }
                          final data = <String, dynamic>{
                            'pole_number': _quickPoleNumC.text.trim(),
                          };
                          if (_quickKeypadC.text.isNotEmpty) {
                            data['keypad_id'] = _quickKeypadC.text.trim();
                          }
                          final lat = double.tryParse(_quickLatC.text);
                          final lng = double.tryParse(_quickLngC.text);
                          if (lat != null) data['latitude'] = lat;
                          if (lng != null) data['longitude'] = lng;

                          if (_quickLandmarksC.text.isNotEmpty) {
                            data['landmarks'] = _quickLandmarksC.text
                                .split(',')
                                .map((e) => e.trim())
                                .where((e) => e.isNotEmpty)
                                .toList();
                          }

                          context.read<PoleBloc>().add(CreatePole(data));

                          _quickPoleNumC.clear();
                          _quickKeypadC.clear();
                          _quickLatC.clear();
                          _quickLngC.clear();
                          _quickLandmarksC.clear();
                          setState(() {
                            _showQuickAddOverlay = false;
                            _quickTappedLocation = null;
                          });
                        },
                        child: const Text('Create Pole'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  void _showCreateDialog(BuildContext context) {
    showDialog(
      context: context,
      builder:
          (ctx) => BlocProvider.value(
            value: context.read<PoleBloc>(),
            child: const PoleFormDialog(),
          ),
    );
  }

  void _showEditDialog(BuildContext context, dynamic pole) {
    showDialog(
      context: context,
      builder:
          (ctx) => BlocProvider.value(
            value: context.read<PoleBloc>(),
            child: PoleFormDialog(pole: pole),
          ),
    );
  }

  void _showDeleteDialog(BuildContext context, int id) {
    showDialog(
      context: context,
      builder:
          (ctx) => AlertDialog(
            title: const Text('Delete Pole'),
            content: const Text('Are you sure? This cannot be undone.'),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.error,
                ),
                onPressed: () {
                  context.read<PoleBloc>().add(DeletePole(id));
                  Navigator.pop(ctx);
                },
                child: const Text('Delete'),
              ),
            ],
          ),
    );
  }
}

class PoleFormDialog extends StatefulWidget {
  final dynamic pole;
  const PoleFormDialog({super.key, this.pole});

  @override
  State<PoleFormDialog> createState() => _PoleFormDialogState();
}

class _PoleFormDialogState extends State<PoleFormDialog> {
  final _poleNumC = TextEditingController();
  final _keypadC = TextEditingController();
  final _latC = TextEditingController();
  final _lngC = TextEditingController();
  final _landmarksC = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  gmap.LatLng? _selectedLocation;
  bool _isFetchingLocation = false;

  @override
  void initState() {
    super.initState();
    if (widget.pole != null) {
      _poleNumC.text = widget.pole.poleNumber ?? '';
      _keypadC.text = widget.pole.keypadId ?? '';
      _latC.text = widget.pole.latitude?.toString() ?? '';
      _lngC.text = widget.pole.longitude?.toString() ?? '';
      _landmarksC.text = widget.pole.landmarks.join(', ');

      if (widget.pole.latitude != null && widget.pole.longitude != null) {
        _selectedLocation = gmap.LatLng(
          widget.pole.latitude!,
          widget.pole.longitude!,
        );
      }
    }
  }

  Future<void> _fetchCurrentLocation() async {
    setState(() => _isFetchingLocation = true);
    try {
      bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        throw Exception('Location services are disabled.');
      }

      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          throw Exception('Location permissions are denied');
        }
      }

      if (permission == LocationPermission.deniedForever) {
        throw Exception('Location permissions are permanently denied.');
      }

      Position position = await Geolocator.getCurrentPosition();
      setState(() {
        _selectedLocation = gmap.LatLng(position.latitude, position.longitude);
        _latC.text = position.latitude.toString();
        _lngC.text = position.longitude.toString();
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString()),
            backgroundColor: AppTheme.error,
          ),
        );
      }
    } finally {
      setState(() => _isFetchingLocation = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final mapUnavailableOnWeb = kIsWeb && !isMapsJsReady;
    final Widget mapWidget =
        mapUnavailableOnWeb
            ? Container(
              color: Colors.black12,
              alignment: Alignment.center,
              padding: const EdgeInsets.all(12),
              child: Text(
                mapsWebUnavailableMessage,
                textAlign: TextAlign.center,
                style:       TextStyle(color: AppTheme.textSecondary),
              ),
            )
            : gmap.GoogleMap(
              mapId: googleMapsMapId,
              markerType: googleMapsMarkerType,
              initialCameraPosition: gmap.CameraPosition(
                target: _selectedLocation ?? const gmap.LatLng(20.5937, 78.9629),
                zoom: _selectedLocation == null ? 4.0 : 15.0,
              ),
              onTap: (point) {
                setState(() {
                  _selectedLocation = point;
                  _latC.text = point.latitude.toString();
                  _lngC.text = point.longitude.toString();
                });
              },
              markers:
                  _selectedLocation == null
                      ? {}
                      : {
                        gmap.Marker(
                          markerId: const gmap.MarkerId('selected_location'),
                          position: _selectedLocation!,
                        ),
                      },
              myLocationButtonEnabled: false,
              zoomControlsEnabled: false,
              mapToolbarEnabled: false,
            );

    return AlertDialog(
      title: Text(widget.pole == null ? 'Add Electric Pole' : 'Edit Pole'),
      content: Form(
        key: _formKey,
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: MediaQuery.of(context).size.width < 640
                ? MediaQuery.of(context).size.width * 0.9
                : 600,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _poleNumC,
                        decoration: const InputDecoration(
                          labelText: 'Pole Number',
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _keypadC,
                        decoration: const InputDecoration(
                          labelText: 'Keypad ID',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                // Map Picker
                const Text(
                  'Location',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                Container(
                  height: 250,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.grey[700]!),
                    color: Colors.grey[900],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Stack(
                    children: [
                      mapWidget,
                      Positioned(
                        right: 8,
                        bottom: 8,
                        child: FloatingActionButton.small(
                          onPressed:
                              _isFetchingLocation
                                  ? null
                                  : _fetchCurrentLocation,
                          child:
                              _isFetchingLocation
                                  ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                  : const Icon(Icons.my_location),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _latC,
                        decoration: const InputDecoration(
                          labelText: 'Latitude',
                          hintText: 'Tap map or type here',
                        ),
                        keyboardType: const TextInputType.numberWithOptions(
                          signed: true,
                          decimal: true,
                        ),
                        onChanged: (val) {
                          final lat = double.tryParse(val);
                          final lng = double.tryParse(_lngC.text);
                          if (lat != null && lng != null) {
                            setState(() {
                              _selectedLocation = gmap.LatLng(lat, lng);
                            });
                          }
                        },
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _lngC,
                        decoration: const InputDecoration(
                          labelText: 'Longitude',
                          hintText: 'Tap map or type here',
                        ),
                        keyboardType: const TextInputType.numberWithOptions(
                          signed: true,
                          decimal: true,
                        ),
                        onChanged: (val) {
                          final lat = double.tryParse(_latC.text);
                          final lng = double.tryParse(val);
                          if (lat != null && lng != null) {
                            setState(() {
                              _selectedLocation = gmap.LatLng(lat, lng);
                            });
                          }
                        },
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _landmarksC,
                  decoration: const InputDecoration(
                    labelText: 'Landmarks (comma-separated)',
                    hintText: 'e.g. Near temple, Bus stop',
                  ),
                  maxLines: 2,
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          onPressed: () {
            final data = <String, dynamic>{};
            if (_poleNumC.text.isNotEmpty) {
              data['pole_number'] = _poleNumC.text.trim();
            }
            if (_keypadC.text.isNotEmpty) {
              data['keypad_id'] = _keypadC.text.trim();
            }
            if (_latC.text.isNotEmpty) {
              data['latitude'] = double.tryParse(_latC.text);
            }
            if (_lngC.text.isNotEmpty) {
              data['longitude'] = double.tryParse(_lngC.text);
            }
            if (_landmarksC.text.isNotEmpty) {
              data['landmarks'] =
                  _landmarksC.text
                      .split(',')
                      .map((e) => e.trim())
                      .where((e) => e.isNotEmpty)
                      .toList();
            }
            if (widget.pole == null) {
              context.read<PoleBloc>().add(CreatePole(data));
            } else {
              context.read<PoleBloc>().add(UpdatePole(widget.pole.id, data));
            }
            Navigator.pop(context);
          },
          child: Text(widget.pole == null ? 'Create' : 'Save'),
        ),
      ],
    );
  }
}