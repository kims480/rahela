import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/transport_doc.dart';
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
        return Scaffold(
          appBar: AppBar(backgroundColor: W.bg, surfaceTintColor: W.bg, title: Text(s.ref, style: TextStyle(fontSize: 15, color: W.muted))),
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
              if (!context.read<Session>().isDemo && s.status != 'CANCELLED') ...[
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
