import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../api/models.dart';
import '../theme.dart';

/// OpenStreetMap view of a shipment: pickup (navy), drop-off (amber) and the truck's last position (blue).
/// Switch to a commercially licensed tile provider before production traffic.
class RouteMapView extends StatelessWidget {
  final Shipment s;
  final double height;
  const RouteMapView(this.s, {super.key, this.height = 220});

  LatLng _city(String c, double? lat, double? lng) {
    if (lat != null && lng != null) return LatLng(lat, lng);
    final p = cityCoords[c] ?? cityCoords['Other']!;
    return LatLng(p[0], p[1]);
  }

  @override
  Widget build(BuildContext context) {
    final a = _city(s.pickupCity, (s.raw['pickupLat'] as num?)?.toDouble(), (s.raw['pickupLng'] as num?)?.toDouble());
    final b = _city(s.dropCity, (s.raw['dropLat'] as num?)?.toDouble(), (s.raw['dropLng'] as num?)?.toDouble());
    final truck = s.lastLat != null && s.lastLng != null ? LatLng(s.lastLat!, s.lastLng!) : null;
    Widget dot(Color c, double size) => Container(
        width: size, height: size,
        decoration: BoxDecoration(color: c, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3),
            boxShadow: const [BoxShadow(color: Color(0x55000000), blurRadius: 4)]));
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: SizedBox(
        height: height,
        child: FlutterMap(
          options: MapOptions(
            initialCameraFit: CameraFit.coordinates(coordinates: [a, b, ?truck], padding: const EdgeInsets.all(36)),
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.pinchZoom | InteractiveFlag.drag),
          ),
          children: [
            TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'om.wasl.wasl_mobile'),
            PolylineLayer(polylines: [Polyline(points: [a, b], color: W.navy.withValues(alpha: .5), strokeWidth: 3, pattern: StrokePattern.dashed(segments: const [8, 6]))]),
            MarkerLayer(markers: [
              Marker(point: a, width: 18, height: 18, child: dot(W.navy, 18)),
              Marker(point: b, width: 18, height: 18, child: dot(W.amber, 18)),
              if (truck != null) Marker(point: truck, width: 24, height: 24, child: dot(W.info, 24)),
            ]),
            const RichAttributionWidget(attributions: [TextSourceAttribution('OpenStreetMap contributors')]),
          ],
        ),
      ),
    );
  }
}
