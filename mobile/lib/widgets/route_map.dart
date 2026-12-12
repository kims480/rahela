import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../api/models.dart';
import '../i18n.dart';
import '../theme.dart';
import 'dash.dart';

/// OpenStreetMap view of a shipment: pickup (navy), drop-off (amber) and the truck's last position (blue).
/// Switch to a commercially licensed tile provider before production traffic.
/// Starts on the schematic corridor map (works offline, matches the design); a button switches to street tiles.
class RouteMapView extends StatefulWidget {
  final Shipment s;
  final double height;
  final bool rounded, street;
  const RouteMapView(this.s, {super.key, this.height = 220, this.rounded = true, this.street = false});
  @override
  State<RouteMapView> createState() => _RouteMapViewState();
}

class _RouteMapViewState extends State<RouteMapView> {
  late bool _street = widget.street;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(widget.rounded ? 18 : 0),
        child: SizedBox(
          height: widget.height,
          child: Stack(fit: StackFit.expand, children: [
            if (_street) _StreetMap(widget.s, height: widget.height) else SchematicMap(widget.s),
            if (!widget.street)
              PositionedDirectional(
                top: 8, end: 8,
                child: Material(
                  color: Colors.white, shape: const CircleBorder(), elevation: 2,
                  child: IconButton(
                    visualDensity: VisualDensity.compact,
                    tooltip: _street ? t('Simple map') : t('Street map'),
                    onPressed: () => setState(() => _street = !_street),
                    icon: Icon(_street ? Icons.map_outlined : Icons.layers_outlined, size: 20, color: const Color(0xFF176B43)),
                  ),
                ),
              ),
          ]),
        ),
      );
}

class _StreetMap extends StatelessWidget {
  final Shipment s;
  final double height;
  const _StreetMap(this.s, {this.height = 220});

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
      borderRadius: BorderRadius.zero,
      child: SizedBox(
        height: height,
        child: FlutterMap(
          options: MapOptions(
            initialCameraFit: CameraFit.coordinates(coordinates: [a, b, ?truck], padding: const EdgeInsets.all(36)),
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.pinchZoom | InteractiveFlag.drag),
          ),
          children: [
            TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'om.rahela.app'),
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

/// Quiet, greyscale corridor map for the home header: pickup, drop-off pin and a truck badge on a dashed route.
class CorridorMap extends StatelessWidget {
  final String from, to;
  final bool compact;
  const CorridorMap({super.key, required this.from, required this.to, this.compact = false});

  LatLng _p(String c) {
    final p = cityCoords[c] ?? cityCoords['Other']!;
    return LatLng(p[0], p[1]);
  }

  @override
  Widget build(BuildContext context) {
    final a = _p(from), b = _p(to == from ? 'Other' : to);
    final mid = LatLng((a.latitude + b.latitude) / 2, (a.longitude + b.longitude) / 2);
    return FlutterMap(
      key: ValueKey('$from-$to'),
      options: MapOptions(
        initialCameraFit: CameraFit.coordinates(coordinates: [a, b], padding: compact ? const EdgeInsets.fromLTRB(50, 50, 50, 40) : const EdgeInsets.fromLTRB(70, 215, 70, 60)),
        interactionOptions: const InteractionOptions(flags: InteractiveFlag.none),
      ),
      children: [
        ColorFiltered(
          // Greyscale tiles; inverted and dimmed in the dark theme.
          colorFilter: ColorFilter.matrix(W.dark
              ? <double>[-.22, -.48, -.07, 0, 200, -.22, -.48, -.07, 0, 206, -.22, -.48, -.07, 0, 202, 0, 0, 0, 1, 0]
              : <double>[.25, .55, .08, 0, 28, .25, .55, .08, 0, 28, .25, .55, .08, 0, 32, 0, 0, 0, 1, 0]),
          child: TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'om.rahela.app'),
        ),
        PolylineLayer(polylines: [
          Polyline(points: [a, b], color: W.amber, strokeWidth: 3.5, pattern: StrokePattern.dashed(segments: const [10, 8])),
        ]),
        MarkerLayer(markers: [
          Marker(point: a, width: 18, height: 18, child: Container(decoration: BoxDecoration(
              color: Colors.white, shape: BoxShape.circle, border: Border.all(color: W.navy, width: 4)))),
          Marker(point: b, width: 40, height: 48, alignment: Alignment.topCenter,
              child: Icon(Icons.location_on, color: W.navy, size: 44)),
          Marker(point: mid, width: 54, height: 36, child: Container(
            decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(12),
                boxShadow: const [BoxShadow(color: Color(0x26176B43), blurRadius: 10, offset: Offset(0, 3))]),
            child: Icon(Icons.local_shipping_rounded, color: W.navy, size: 22),
          )),
        ]),
      ],
    );
  }
}
