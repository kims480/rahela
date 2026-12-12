import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../../widgets/transport_doc.dart';
import '../../widgets/report_problem.dart';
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
        final canCancel = const ['REQUESTED', 'QUOTED', 'BOOKED', 'ASSIGNED'].contains(s.status);
        if (s.isActive || s.status == 'DELIVERED' || s.status == 'DISPUTED') return _tracking(s, reload, canCancel);
        return Scaffold(
          appBar: AppBar(title: Text(s.ref)),
          body: RefreshIndicator(
            onRefresh: reload,
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 32), children: [
              CalmHeader(overline: '${s.cargoLabel} · ${s.weightT.toStringAsFixed(0)} t · ${s.truckLabel}', title: s.route),
              if (s.status != 'QUOTED') Padding(
                padding: const EdgeInsets.fromLTRB(4, 0, 4, 14),
                child: Text(shipmentSentence(s), style: TextStyle(fontSize: 16, color: W.ink, height: 1.35)),
              ),
              if (s.status == 'QUOTED' && q != null) ..._quote(s, q, api) else ..._journey(s),
              if (s.status == 'DELIVERED') ...[const SizedBox(height: 12), _RateCard(s: s, onRated: () => setState(() => _v++))],
              const SizedBox(height: 12),
              Group(children: [
                Row2(icon: Icons.radio_button_checked, iconColor: W.navy, title: '${t('Pickup')} · ${s.pickupCity}', sentence: s.pickupAddress,
                    trailing: whenLabel(s.pickupAt)),
                Row2(icon: Icons.location_on_outlined, iconColor: W.amber, title: '${t('Drop-off')} · ${s.dropCity}', sentence: s.dropAddress),
                if (s.invoiceTotal != null)
                  Row2(icon: Icons.receipt_long_outlined, title: t('Invoice'), sentence: '${s.invoice?['number'] ?? ''}',
                      trailing: omr(s.invoiceTotal!)),
              ]),
              if (s.status != 'CANCELLED') ...[
                SectionTitle(t('Transport document')),
                TransportDocSection(key: ValueKey('doc$_v'), shipmentId: s.id, canEdit: true),
              ],
              if (canCancel)
                Padding(
                  padding: const EdgeInsets.only(top: 18),
                  child: Center(child: TextButton(
                    onPressed: _busy ? null : () => _confirmCancel(s.id),
                    child: Text(t('Cancel shipment'), style: TextStyle(color: W.muted, fontWeight: FontWeight.w600)),
                  )),
                ),
            ]),
          ),
        );
      },
    );
  }

  bool _street = false;

  /// Tracking layout: map on top, details on a sheet, driver and truck, status stepper, actions.
  Widget _tracking(Shipment s, Future<void> Function() reload, bool canCancel) {
    final ev = {for (final e in s.events) e.status: e};
    const steps = ['ASSIGNED', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
    final order = ['BOOKED', 'ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF', 'DELIVERED'];
    final at = order.indexOf(s.status == 'DISPUTED' ? 'DELIVERED' : s.status);
    final current = (s.status == 'DELIVERED' || s.status == 'DISPUTED') ? steps.length : steps.lastIndexWhere((st) => order.indexOf(st) <= at);
    final km = s.distanceKm;
    final eta = estimatedArrival(s);
    final top = MediaQuery.paddingOf(context).top;
    return Scaffold(
      body: RefreshIndicator(
        onRefresh: reload,
        edgeOffset: top + 56,
        child: CustomScrollView(slivers: [
          SliverAppBar(
            pinned: true,
            expandedHeight: 250,
            title: Text(s.ref),
            actions: [
              IconButton(
                tooltip: _street ? t('Simple map') : t('Street map'),
                onPressed: () => setState(() => _street = !_street),
                icon: Icon(_street ? Icons.map_outlined : Icons.layers_outlined),
              ),
            ],
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(fit: StackFit.expand, children: [
                if (_street) Padding(padding: EdgeInsets.only(top: top + 56), child: RouteMapView(s, height: 330, rounded: false, street: true)) else SchematicMap(s),
                PositionedDirectional(
                  start: 16, bottom: 40,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6)]),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Container(width: 8, height: 8, decoration: BoxDecoration(color: s.status == 'DELIVERED' ? Colors.grey : calmGreen, shape: BoxShape.circle)),
                      const SizedBox(width: 6),
                      Text(s.status == 'DELIVERED' ? t('Delivered') : t('Live tracking'), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: Color(0xFF14231B))),
                    ]),
                  ),
                ),
              ]),
            ),
          ),
          SliverToBoxAdapter(child: Container(
            transform: Matrix4.translationValues(0, -24, 0),
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
            decoration: BoxDecoration(color: W.bg, borderRadius: const BorderRadius.vertical(top: Radius.circular(26))),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Center(child: Container(width: 44, height: 4, margin: const EdgeInsets.only(bottom: 14), decoration: BoxDecoration(color: W.line, borderRadius: BorderRadius.circular(99)))),
              Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(s.ref, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: W.ink)),
                  Text(routeOf(s.pickupCity, s.dropCity), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: W.ink.withValues(alpha: .8))),
                ])),
                StatusPill(s.status),
              ]),
              const SizedBox(height: 6),
              Text(shipmentSentence(s), style: TextStyle(fontSize: 13.5, color: W.muted)),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                decoration: dashCard(),
                child: FactsRow([
                  (Icons.inventory_2_outlined, t('Cargo'), t(s.cargoLabel)),
                  (Icons.scale_outlined, t('Weight'), tons(s.weightT)),
                  (Icons.route_outlined, t('Distance'), km == null ? '—' : kms(km)),
                  (Icons.schedule_rounded, s.status == 'DELIVERED' ? t('Delivered') : t('ETA'), s.status == 'DELIVERED' ? whenLabel(ev['DELIVERED']?.at) : eta == null ? '—' : hm(eta)),
                ]),
              ),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: _personCard(s)),
                const SizedBox(width: 10),
                Expanded(child: _truckCard(s)),
              ]),
              const SizedBox(height: 18),
              Text(t('Shipment status'), style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: W.ink)),
              const SizedBox(height: 12),
              TrackStepper(current: current, steps: [
                (t('Truck confirmed'), Icons.assignment_turned_in_outlined),
                (t('Loaded'), Icons.inventory_outlined),
                (t('On the way'), Icons.local_shipping_outlined),
                (t('At drop-off'), Icons.place_outlined),
                (t('Delivered'), Icons.verified_outlined),
              ]),
              const SizedBox(height: 18),
              Row(children: [
                if (s.status != 'DELIVERED' && s.driverName != null) ...[
                  Expanded(child: FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(46), backgroundColor: const Color(0xFFC99A3E), foregroundColor: Colors.white),
                    onPressed: () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${t('Call driver')} ${s.driverPhone ?? ''}'))),
                    icon: const Icon(Icons.phone_rounded, size: 18), label: Text(t('Call driver')))),
                  const SizedBox(width: 10),
                ],
                Expanded(child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)),
                  onPressed: () => showModalBottomSheet(context: context, showDragHandle: true, backgroundColor: W.bg, isScrollControlled: true,
                      builder: (_) => SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Container(padding: const EdgeInsets.fromLTRB(18, 10, 18, 10), decoration: cardDecoration(), child: CalmSteps([
                          for (final st in order)
                            (t(statusLabels[st] ?? st), ev[st] == null ? null : whenLabel(ev[st]!.at), order.indexOf(st) < at || s.status == 'DELIVERED' ? 2 : (st == s.status ? 1 : 0)),
                        ])),
                      ])))),
                  icon: const Icon(Icons.list_alt_rounded, size: 18), label: Text(t('Timeline')))),
              ]),
              if (s.status == 'DELIVERED' || s.status == 'DISPUTED') ...[const SizedBox(height: 14), _RateCard(s: s, onRated: () => setState(() => _v++))],
              if (s.incidents.isNotEmpty) ...[
                SectionTitle(lx('Problems reported', 'المشاكل المبلّغ عنها', 'رپورٹ شدہ مسائل')),
                IncidentList(s.incidents),
              ],
              const SizedBox(height: 12),
              ReportProblemButton(shipment: s, onReported: () => setState(() => _v++)),
              const SizedBox(height: 14),
              Group(children: [
                Row2(icon: Icons.radio_button_checked, iconColor: W.navy, title: '${t('Pickup')} · ${s.pickupCity}', sentence: s.pickupAddress, trailing: whenLabel(s.pickupAt)),
                Row2(icon: Icons.location_on_outlined, iconColor: const Color(0xFFC08A2E), title: '${t('Drop-off')} · ${s.dropCity}', sentence: s.dropAddress),
                if (s.invoiceTotal != null)
                  Row2(icon: Icons.receipt_long_outlined, title: t('Invoice'), sentence: '${s.invoice?['number'] ?? ''}', trailing: omr(s.invoiceTotal!)),
              ]),
              SectionTitle(t('Transport document')),
              TransportDocSection(key: ValueKey('doc$_v'), shipmentId: s.id, canEdit: true),
              if (canCancel)
                Padding(padding: const EdgeInsets.only(top: 14), child: Center(child: TextButton(
                  onPressed: _busy ? null : () => _confirmCancel(s.id),
                  child: Text(t('Cancel shipment'), style: TextStyle(color: W.muted, fontWeight: FontWeight.w600))))),
              SizedBox(height: MediaQuery.paddingOf(context).bottom + 8),
            ]),
          )),
        ]),
      ),
    );
  }

  Widget _personCard(Shipment s) {
    final name = s.driverName ?? t('Driver to be confirmed');
    final initials = name.split(' ').where((w) => w.isNotEmpty).take(2).map((w) => w[0]).join();
    return Container(
      height: 72,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: dashCard(radius: 16),
      child: Row(children: [
        CircleAvatar(radius: 21, backgroundColor: W.navySoft, child: Text(initials, style: TextStyle(color: W.navy, fontWeight: FontWeight.w800))),
        const SizedBox(width: 9),
        Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: W.ink))),
            if (s.driverName != null) ...[const SizedBox(width: 3), const Icon(Icons.verified_rounded, size: 15, color: calmGreen)],
          ]),
          Text(t('Driver'), style: TextStyle(fontSize: 12, color: W.muted)),
        ])),
      ]),
    );
  }

  Widget _truckCard(Shipment s) => Container(
        height: 72,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: dashCard(radius: 16),
        child: Row(children: [
          Container(width: 42, height: 42, decoration: BoxDecoration(color: W.navySoft, borderRadius: BorderRadius.circular(12)),
              child: Icon(Icons.local_shipping_rounded, color: W.navy)),
          const SizedBox(width: 9),
          Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
              decoration: BoxDecoration(border: Border.all(color: W.ink.withValues(alpha: .6)), borderRadius: BorderRadius.circular(5), color: W.card),
              child: Text(s.plate ?? '—', textDirection: TextDirection.ltr, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: W.ink, letterSpacing: .5)),
            ),
            const SizedBox(height: 3),
            Text(s.truckLabel, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: W.muted)),
          ])),
        ]),
      );

  Future<void> _confirmCancel(String id) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(t('Cancel this shipment?')),
        content: Text(t('Free cancellation applies until 12 hours before pickup.')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('Keep'))),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(t('Cancel shipment'))),
        ],
      ),
    );
    if (ok == true && mounted) _act(() => context.read<Session>().api.cancel(id));
  }

  /// Quote: price first, terms as plain sentences, one decision.
  List<Widget> _quote(Shipment s, Quote q, dynamic api) => [
        FocusBlock(
          lead: t('Needs you now'),
          leadTail: q.validUntil == null ? null : (lx('price held until ${hm(q.validUntil!.toLocal())}', 'السعر ثابت حتى ${hm(q.validUntil!.toLocal())}', 'قیمت ${hm(q.validUntil!.toLocal())} تک برقرار')),
          rows: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 6),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(omr(q.total), style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w700, letterSpacing: -.6)),
                Text(lx('Fixed price including 5% VAT. No surprise charges.', 'سعر ثابت شامل ضريبة ٥٪. بدون رسوم مفاجئة.', '5% VAT سمیت طے شدہ قیمت۔ کوئی اچانک چارجز نہیں۔'),
                    style: TextStyle(fontSize: 13.5, color: W.muted)),
                if (q.discount > 0) Padding(padding: const EdgeInsets.only(top: 6),
                    child: Text(lx('Promo code ${q.promoCode}: ${omr(q.discount)} off before VAT.', 'رمز الخصم ${q.promoCode}: خصم ${omr(q.discount)} قبل الضريبة.', 'پرومو کوڈ ${q.promoCode}: VAT سے پہلے ${omr(q.discount)} رعایت۔'),
                        style: TextStyle(fontSize: 13.5, color: W.navy, fontWeight: FontWeight.w600))),
                const SizedBox(height: 14),
                _sentence(Icons.schedule_rounded, lx('Truck arrives between ${hm(q.arrivalFrom)} and ${hm(q.arrivalTo)}, ${dayTime(q.arrivalFrom).split(' · ').first}.', 'تصل الشاحنة بين ${hm(q.arrivalFrom)} و${hm(q.arrivalTo)}، ${dayTime(q.arrivalFrom).split(' · ').first}.', 'ٹرک ${hm(q.arrivalFrom)} اور ${hm(q.arrivalTo)} کے درمیان پہنچے گا، ${dayTime(q.arrivalFrom).split(' · ').first}۔')),
                _sentence(Icons.hourglass_empty_rounded, lx('${q.freeLoadingH} h free loading, then OMR ${q.waitingRate.toStringAsFixed(0)} per hour.', '${q.freeLoadingH} ساعة تحميل مجانية، ثم ${q.waitingRate.toStringAsFixed(0)} ر.ع للساعة.', '${q.freeLoadingH} گھنٹے مفت لوڈنگ، پھر ${q.waitingRate.toStringAsFixed(0)} ر.ع فی گھنٹہ۔')),
                _sentence(Icons.verified_outlined, lx('Verified carrier, chosen by ${s.dispatcherName ?? 'your dispatcher'}.', 'ناقل موثّق يختاره ${s.dispatcherName ?? 'المنسق'}.', 'تصدیق شدہ کیریئر، ${s.dispatcherName ?? 'آپ کے ڈسپیچر'} کا منتخب کردہ۔')),
              ]),
            ),
          ],
          secondary: t('Decline'),
          primary: t('Approve & book'),
          onSecondary: _busy ? null : () => _act(() => api.declineQuote(s.id)),
          onPrimary: _busy ? null : () => _act(() => api.acceptQuote(s.id)),
        ),
      ];

  Widget _sentence(IconData i, String text) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(i, size: 18, color: W.muted),
          const SizedBox(width: 12),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 14.5, height: 1.35))),
        ]),
      );

  /// Journey: map, the driver, then steps (done ones quiet, the current one clear).
  List<Widget> _journey(Shipment s) {
    const steps = [
      ('BOOKED', 'Booked'),
      ('ASSIGNED', 'Truck confirmed'),
      ('EN_ROUTE', 'On the way to pickup'),
      ('AT_PICKUP', 'At pickup'),
      ('LOADED', 'Loaded and photographed'),
      ('IN_TRANSIT', 'On the way'),
      ('AT_DROPOFF', 'At drop-off'),
      ('DELIVERED', 'Delivered with signed proof'),
    ];
    final ev = {for (final e in s.events) e.status: e};
    final current = steps.indexWhere((st) => st.$1 == s.status);
    final started = !['REQUESTED', 'CANCELLED'].contains(s.status);
    return [
      if (started) ...[RouteMapView(s, height: 200), const SizedBox(height: 12)],
      if (s.driverName != null)
        FocusBlock(
          lead: s.status == 'DELIVERED' ? t('Your driver') : t('Your driver'),
          leadTail: s.plate,
          leadColor: W.navy,
          rows: [
            Row2(icon: Icons.person_outline, iconColor: W.navy, title: s.driverName!, sentence: '${s.carrierName ?? ''} · ${s.truckLabel}',
                trailingWidget: s.status == 'DELIVERED' ? null : IconButton.filled(
                  style: IconButton.styleFrom(backgroundColor: W.navy, foregroundColor: W.onNavy),
                  tooltip: t('Call driver'),
                  onPressed: () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${t('Call driver')} ${s.driverPhone ?? ''}'))),
                  icon: Icon(Icons.phone, color: W.onNavy, size: 20),
                )),
          ],
        ),
      if (started) ...[
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.fromLTRB(18, 10, 18, 10),
          decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(20)),
          child: CalmSteps([
            for (var i = 0; i < steps.length; i++)
              (t(steps[i].$2), ev[steps[i].$1] == null ? null : whenLabel(ev[steps[i].$1]!.at),
                  s.status == 'DELIVERED' || i < current ? 2 : (i == current ? 1 : 0)),
          ]),
        ),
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
    return Container(
      decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(20)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(rated != null ? t('Your rating') : t('How did it go?'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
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
            Text('“${widget.s.ratingComment}”', style: TextStyle(color: W.muted)),
        ]),
      ),
    );
  }
}
