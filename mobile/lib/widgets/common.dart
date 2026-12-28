import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../i18n.dart';
import '../theme.dart';

DateTime? parseDate(dynamic v) => v == null ? null : DateTime.tryParse('$v')?.toLocal();
double num0(dynamic v) => v == null ? 0 : (v is num ? v.toDouble() : double.tryParse('$v') ?? 0);

String omr(double v) => 'OMR ${NumberFormat('#,##0.000').format(v)}';
String hm(DateTime? d) => d == null ? '' : DateFormat('HH:mm').format(d);
String dayTime(DateTime? d) => d == null ? '' : DateFormat('EEE d MMM · HH:mm').format(d);

class BrandMark extends StatelessWidget {
  final String suffix;
  final Color color;
  const BrandMark({super.key, this.suffix = '', this.color = Colors.white});
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        ClipRRect(borderRadius: BorderRadius.circular(9), child: Image.asset('assets/brand/logo.png', width: 34, height: 34)),
        const SizedBox(width: 9),
        Text.rich(TextSpan(children: [
          TextSpan(text: 'Rahelah', style: TextStyle(color: color)),
          TextSpan(text: '.', style: TextStyle(color: W.amber)),
          if (suffix.isNotEmpty) TextSpan(text: ' $suffix', style: TextStyle(color: color.withValues(alpha: .7), fontWeight: FontWeight.w500)),
        ]), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -.2)),
      ]);
}

class StatusChip extends StatelessWidget {
  final String status;
  const StatusChip(this.status, {super.key});
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (status) {
      'REQUESTED' || 'QUOTED' => (W.warnSoft, W.warn),
      'DELIVERED' => (const Color(0xFFE3F0EC), const Color(0xFF0F4D3F)),
      'CANCELLED' => (const Color(0xFFEEF1F3), W.muted),
      _ => (W.infoSoft, W.info),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Text(statusLabels[status] ?? status, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: fg)),
    );
  }
}

/// Progress bar fraction through the delivery journey.
double journeyProgress(String status) {
  const order = ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
  final i = order.indexOf(status == 'DISPUTED' ? 'DELIVERED' : status);
  return i < 0 ? 0 : (i + 1) / order.length;
}

class ShipmentCard extends StatelessWidget {
  final Shipment s;
  final VoidCallback? onTap;
  const ShipmentCard(this.s, {super.key, this.onTap});
  @override
  Widget build(BuildContext context) => Card(
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text('${s.ref} · ${s.cargoLabel} ${s.weightT.toStringAsFixed(0)} t',
                    style: TextStyle(fontSize: 12, color: W.muted))),
                StatusChip(s.status),
              ]),
              const SizedBox(height: 8),
              Text(s.route, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(3),
                child: LinearProgressIndicator(value: journeyProgress(s.status), minHeight: 6,
                    backgroundColor: const Color(0xFFE8ECEF), color: W.navy),
              ),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: Text([s.truckLabel, if (s.driverName != null) s.driverName].join(' · '),
                    style: TextStyle(fontSize: 12, color: W.muted))),
                Text(dayTime(s.pickupAt), style: TextStyle(fontSize: 12, color: W.muted)),
              ]),
            ]),
          ),
        ),
      );
}

class Timeline extends StatelessWidget {
  final List<(String label, String sub, int state)> steps; // state: 2 done, 1 current, 0 todo
  const Timeline(this.steps, {super.key, this.dark = false});
  final bool dark;
  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < steps.length; i++)
          IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(
                width: 18,
                child: Column(children: [
                  const SizedBox(height: 3),
                  Container(
                    width: 14, height: 14,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: steps[i].$3 == 2 ? (dark ? W.amber : W.navy) : steps[i].$3 == 1 ? W.amber : null,
                      border: steps[i].$3 == 0 ? Border.all(color: const Color(0xFFC3CDD4), width: 2) : null,
                      boxShadow: steps[i].$3 == 1 ? [BoxShadow(color: W.warnSoft, spreadRadius: 4)] : null,
                    ),
                  ),
                  if (i < steps.length - 1) Expanded(child: Container(width: 2, color: dark ? const Color(0xFF2A4556) : W.line)),
                ]),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(steps[i].$1, style: TextStyle(fontSize: 14,
                        fontWeight: steps[i].$3 == 1 ? FontWeight.w700 : FontWeight.w500,
                        color: dark ? (steps[i].$3 == 0 ? const Color(0xFF7F96A4) : Colors.white) : (steps[i].$3 == 0 ? const Color(0xFF7A8791) : W.ink))),
                    if (steps[i].$2.isNotEmpty)
                      Text(steps[i].$2, style: TextStyle(fontSize: 12, color: dark ? const Color(0xFF9FB3C0) : W.muted)),
                  ]),
                ),
              ),
            ]),
          ),
      ]);
}

class KV extends StatelessWidget {
  final String k, v;
  const KV(this.k, this.v, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(children: [
          Expanded(child: Text(k, style: TextStyle(fontSize: 13, color: W.muted))),
          Text(v, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
        ]),
      );
}

void showError(BuildContext context, Object e) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(
    content: Text(e is ApiException ? t(e.message) : 'Could not reach the server. Check your connection.'),
    behavior: SnackBarBehavior.floating,
  ));
}

/// Loads a future, shows a spinner, error with retry, then the builder.
class Loader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final Widget Function(BuildContext, T, Future<void> Function() reload) builder;
  const Loader({super.key, required this.load, required this.builder});
  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  late Future<T> _f = widget.load();
  Future<void> reload() async {
    final f = widget.load();
    setState(() => _f = f);
    await f.catchError((_) => null as T);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
        future: _f,
        builder: (c, snap) {
          if (snap.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
          if (snap.hasError) {
            return Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text(snap.error is ApiException ? snap.error.toString() : 'Could not reach the server', style: TextStyle(color: W.muted)),
              const SizedBox(height: 12),
              TextButton(onPressed: reload, child: const Text('Try again')),
            ]));
          }
          return widget.builder(c, snap.data as T, reload);
        },
      );
}

/// Selectable truck card with a check badge, used on home and in the request form.
class TruckCard extends StatelessWidget {
  final String type;
  final bool selected;
  final VoidCallback onTap;
  const TruckCard({super.key, required this.type, required this.selected, required this.onTap});

  static const _icon = {'PICKUP': Icons.airport_shuttle_rounded, 'CAR_CARRIER': Icons.emoji_transportation_rounded, 'DYNA': Icons.local_shipping_rounded};

  @override
  Widget build(BuildContext context) => Stack(clipBehavior: Clip.none, children: [
        Material(
          color: selected ? W.camelSoft : W.card,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16),
              side: BorderSide(color: selected ? W.amber : W.line, width: selected ? 1.6 : 1)),
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 14, 12, 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                SizedBox(height: 36, child: Align(alignment: AlignmentDirectional.bottomStart,
                    child: Icon(_icon[type] ?? Icons.local_shipping_rounded, size: 30, color: selected ? W.navy : const Color(0xFFA9B5AE)))),
                const SizedBox(height: 8),
                Text(t(truckLabels[type] ?? type), maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: selected ? W.navy : W.ink)),
                Text(t(truckCaps[type] ?? ''), style: TextStyle(fontSize: 11, color: W.muted)),
              ]),
            ),
          ),
        ),
        if (selected)
          PositionedDirectional(top: -7, end: -7, child: Container(
            width: 22, height: 22,
            decoration: BoxDecoration(color: W.navy, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)),
            child: const Icon(Icons.check, size: 13, color: Colors.white),
          )),
      ]);
}
