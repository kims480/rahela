import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';
import '../../widgets/route_map.dart';

/// One screen for the whole life of a shipment: waiting, quote approval, tracking, POD.
class ShipmentScreen extends StatefulWidget {
  final String id;
  const ShipmentScreen({super.key, required this.id});
  @override
  State<ShipmentScreen> createState() => _ShipmentScreenState();
}

class _ShipmentScreenState extends State<ShipmentScreen> {
  int _v = 0;
  bool _busy = false;

  Future<void> _act(Future<void> Function() f) async {
    setState(() => _busy = true);
    try {
      await f();
      setState(() => _v++);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final api = context.read<Session>().api;
    return Loader<Shipment>(
      key: ValueKey(_v),
      load: () => api.shipment(widget.id),
      builder: (context, s, reload) {
        final q = s.openQuote;
        return Scaffold(
          appBar: AppBar(title: Text(s.status == 'QUOTED' ? t('Your quote is ready') : s.ref)),
          body: RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.all(16), children: [
              _header(s),
              const SizedBox(height: 12),
              if (s.status == 'REQUESTED') _waiting(),
              if (s.status == 'QUOTED' && q != null) ..._quote(s, q, api),
              if (!['REQUESTED', 'QUOTED'].contains(s.status)) ..._tracking(s),
              if (const ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED'].contains(s.status)) ...[
                const SizedBox(height: 16),
                TextButton.icon(
                  onPressed: _busy ? null : () => _confirmCancel(s.id),
                  icon: const Icon(Icons.close, color: Color(0xFFB5470B)),
                  label: Text(t('Cancel shipment'), style: const TextStyle(color: Color(0xFFB5470B))),
                ),
              ],
            ]),
          ),
        );
      },
    );
  }

  Future<void> _confirmCancel(String id) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Cancel this shipment?'),
        content: const Text('Free cancellation applies until 12 hours before pickup.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Cancel shipment')),
        ],
      ),
    );
    if (ok == true && mounted) _act(() => context.read<Session>().api.cancel(id));
  }

  Widget _header(Shipment s) => Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${s.ref} · ${s.cargoLabel} ${s.weightT.toStringAsFixed(0)} t · ${s.truckLabel}',
                  style: const TextStyle(fontSize: 12, color: W.muted))),
              StatusChip(s.status),
            ]),
            const SizedBox(height: 6),
            Text(s.route, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
            const SizedBox(height: 4),
            Text('${s.pickupAddress} → ${s.dropAddress}', style: const TextStyle(fontSize: 12, color: W.muted)),
            Text('Pickup ${dayTime(s.pickupAt)}', style: const TextStyle(fontSize: 12, color: W.muted)),
          ]),
        ),
      );

  Widget _waiting() => Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(children: [
            const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)),
            const SizedBox(width: 14),
            Expanded(child: Text('${t('Waiting for quote')}. A dispatcher is checking verified carriers on your route.',
                style: const TextStyle(fontSize: 13))),
          ]),
        ),
      );

  List<Widget> _quote(Shipment s, Quote q, dynamic api) => [
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: W.navy, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(s.distanceKm == null ? s.route : '${s.route} · ${s.distanceKm} km', style: const TextStyle(color: Color(0xFFB9BCD6), fontSize: 12)),
            const SizedBox(height: 6),
            Text(omr(q.total), style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w600)),
            const Text('incl. 5% VAT · fixed price, no surprise charges', style: TextStyle(color: Color(0xFFB9BCD6), fontSize: 12)),
          ]),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(children: [
              KV('Freight · ${s.truckLabel}', omr(q.price)),
              KV('VAT 5%', omr(q.vat)),
              const Divider(),
              KV('Arrival window', '${dayTime(q.arrivalFrom)}–${hm(q.arrivalTo)}'),
              KV('Free loading time', '${q.freeLoadingH} h, then OMR ${q.waitingRate.toStringAsFixed(0)}/h'),
              KV('Quote valid until', dayTime(q.validUntil)),
            ]),
          ),
        ),
        const SizedBox(height: 12),
        if (s.carrierName != null || s.dispatcherName != null)
          Card(child: ListTile(
            leading: const CircleAvatar(backgroundColor: W.infoSoft, child: Icon(Icons.verified_outlined, color: W.info)),
            title: const Text('Verified carrier', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
            subtitle: Text('Your dispatcher: ${s.dispatcherName ?? '-'}'),
          )),
        const SizedBox(height: 16),
        Row(children: [
          Expanded(child: OutlinedButton(onPressed: _busy ? null : () => _act(() => api.declineQuote(s.id)), child: Text(t('Decline')))),
          const SizedBox(width: 10),
          Expanded(child: FilledButton(style: amberButton(), onPressed: _busy ? null : () => _act(() => api.acceptQuote(s.id)),
              child: Text(t('Approve & book')))),
        ]),
      ];

  List<Widget> _tracking(Shipment s) {
    const steps = [
      ('BOOKED', 'Booked & quote approved'),
      ('ASSIGNED', 'Truck confirmed'),
      ('AT_PICKUP', 'Arrived at pickup'),
      ('LOADED', 'Loaded · photos and tally'),
      ('IN_TRANSIT', 'In transit'),
      ('AT_DROPOFF', 'Arrived at drop-off'),
      ('DELIVERED', 'Delivered · signed proof of delivery'),
    ];
    final ev = {for (final e in s.events) e.status: e};
    final current = steps.indexWhere((st) => st.$1 == s.status);
    return [
      if (s.status != 'CANCELLED') ...[RouteMapView(s), const SizedBox(height: 12)],
      if (s.driverName != null)
        Card(child: ListTile(
          leading: CircleAvatar(backgroundColor: const Color(0xFF2E3570),
              child: Text(s.driverName![0], style: const TextStyle(color: Colors.white))),
          title: Text(s.driverName!, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
          subtitle: Text('${s.truckLabel} · plate ${s.plate ?? '-'}'),
          trailing: IconButton.filled(
            style: IconButton.styleFrom(backgroundColor: W.navy),
            tooltip: 'Call driver',
            onPressed: () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Call ${s.driverPhone ?? ''}'))),
            icon: const Icon(Icons.phone, color: Colors.white),
          ),
        )),
      const SizedBox(height: 12),
      Card(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 16, 14, 4),
          child: Timeline([
            for (var i = 0; i < steps.length; i++)
              (
                steps[i].$2,
                ev[steps[i].$1] != null ? '${dayTime(ev[steps[i].$1]!.at)}${ev[steps[i].$1]!.note != null ? ' · ${ev[steps[i].$1]!.note}' : ''}' : '',
                s.status == 'DELIVERED' || i < current ? 2 : i == current ? 1 : 0,
              ),
          ]),
        ),
      ),
      if (s.status == 'DELIVERED') ...[const SizedBox(height: 12), _RateCard(s: s, onRated: () => setState(() => _v++))],
      if (s.invoiceTotal != null) ...[
        const SizedBox(height: 12),
        Card(child: ListTile(
          leading: const Icon(Icons.receipt_long_outlined, color: W.navy),
          title: const Text('Invoice issued', style: TextStyle(fontWeight: FontWeight.w600)),
          trailing: Text(omr(s.invoiceTotal!), style: const TextStyle(fontWeight: FontWeight.w700)),
        )),
      ],
    ];
  }
}

class _RateCard extends StatefulWidget {
  final Shipment s;
  final VoidCallback onRated;
  const _RateCard({required this.s, required this.onRated});
  @override
  State<_RateCard> createState() => _RateCardState();
}

class _RateCardState extends State<_RateCard> {
  int _r = 0;
  final _c = TextEditingController();
  @override
  Widget build(BuildContext context) {
    final rated = widget.s.rating;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(rated != null ? 'Your rating' : t('Rate this delivery'), style: const TextStyle(fontWeight: FontWeight.w700)),
          Row(children: [
            for (var i = 1; i <= 5; i++)
              IconButton(
                tooltip: '$i stars',
                onPressed: rated != null ? null : () => setState(() => _r = i),
                icon: Icon(i <= (rated ?? _r) ? Icons.star_rounded : Icons.star_outline_rounded, color: W.amber, size: 32),
              ),
          ]),
          if (rated == null) ...[
            TextField(controller: _c, decoration: const InputDecoration(hintText: 'Comment (optional)')),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: _r == 0 ? null : () async {
                try {
                  await context.read<Session>().api.rate(widget.s.id, _r, _c.text.trim());
                  widget.onRated();
                } catch (e) {
                  if (context.mounted) showError(context, e);
                }
              },
              child: const Text('Submit rating'),
            ),
          ] else if (widget.s.ratingComment != null)
            Text('“${widget.s.ratingComment}”', style: const TextStyle(color: W.muted)),
        ]),
      ),
    );
  }
}
