import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
import '../../widgets/location_explainer.dart';
import '../../widgets/simple.dart';
import '../shipper/book_wizard.dart' show cargoIcons, cargoName;
import 'job_screen.dart';
import '../../location_reporter.dart';
import '../notifications_screen.dart';
import '../common/account_tab.dart';
import '../security_screen.dart';

/// Driver app: dark, high-contrast UI for use in the cab.
class DriverHome extends StatefulWidget {
  const DriverHome({super.key});
  @override
  State<DriverHome> createState() => _DriverHomeState();
}

class _DriverHomeState extends State<DriverHome> {
  int _v = 0;
  bool _online = true;
  late final LocationReporter _loc = LocationReporter(
    context.read<Session>().api,
    explain: () async => mounted && await explainLocation(context),
    onChanged: () { if (mounted) setState(() {}); },
  );

  @override
  void dispose() {
    _loc.dispose();
    super.dispose();
  }

  /// Share position only while online with at least one active job.
  void _syncLocation(bool hasActive) {
    if (_online && hasActive) {
      _loc.start();
    } else {
      _loc.stop();
    }
  }

  static const _soft = Color(0xFFA8C4B5);


  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final api = session.api;
    return Scaffold(
      body: SafeArea(
        top: false,
        child: Loader<Map<String, List<Shipment>>>(
          key: ValueKey(_v),
          load: api.driverJobs,
          builder: (context, jobs, reload) {
            final active = jobs['active']!, offers = jobs['offers']!, done = jobs['done']!;
            _syncLocation(active.isNotEmpty);
            double pending = 0;
            DateTime? next;
            for (final s in done) {
              final p = s.raw['payout'];
              if (p == null || p['status'] != 'SCHEDULED') continue;
              pending += double.parse('${p['amount']}');
              final when = DateTime.tryParse('${p['scheduledOn']}')?.toLocal();
              if (when != null && (next == null || when.isBefore(next))) next = when;
            }
            final menu = PopupMenuButton<String>(
              iconColor: Colors.white,
              onSelected: (v) => v == 'out' ? session.signOut() : v == 'sec'
                  ? Navigator.push(context, MaterialPageRoute(builder: (_) => const SecurityScreen()))
                  : v == 'fb' ? Navigator.push(context, MaterialPageRoute(builder: (_) => const FeedbackScreen()))
                  : v == 'guide' ? openGuide('DRIVER')
                  : v == 'theme' ? setThemeMode(W.dark ? ThemeMode.light : ThemeMode.dark)
                  : setState(L.toggle),
              itemBuilder: (_) => [
                PopupMenuItem(value: 'sec', child: Text(t('Sign-in and security'))),
                PopupMenuItem(value: 'theme', child: Text(W.dark ? t('Light') : t('Dark'))),
                PopupMenuItem(value: 'guide', child: Text(t('Guide'))),
                PopupMenuItem(value: 'fb', child: Text(t('Feedback and problems'))),
                PopupMenuItem(value: 'out', child: Text(t('Sign out'))),
              ],
            );
            return DashPage(
              onRefresh: reload,
              hero: DashHero(
                name: session.name,
                role: session.companyName.isEmpty ? t('Driver') : session.companyName,
                roleIcon: Icons.badge_outlined,
                bell: NotificationBell(key: ValueKey('bell$_v')),
                actions: [
                  InkWell(
                    borderRadius: BorderRadius.circular(99),
                    onTap: () => setState(() => _online = !_online),
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(10, 6, 12, 6),
                      decoration: BoxDecoration(color: Colors.white.withValues(alpha: .10), borderRadius: BorderRadius.circular(99),
                          border: Border.all(color: Colors.white.withValues(alpha: .18))),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        Container(width: 8, height: 8, decoration: BoxDecoration(color: _online ? const Color(0xFF6FE3A3) : _soft, shape: BoxShape.circle)),
                        const SizedBox(width: 6),
                        Text(_online ? t('Online') : t('Offline'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 13)),
                      ]),
                    ),
                  ),
                  menu,
                ],
                kpis: const [],
              ),
              children: [
                // The one thing to do now.
                if (!_online)
                  NextCard(
                    icon: Icons.power_settings_new_rounded, color: Colors.blueGrey, pulse: false,
                    title: lx('You are offline', 'أنت غير متصل', 'آپ آف لائن ہیں'),
                    sub: lx('Go online to get new jobs.', 'اتصل لتصلك مهام جديدة.', 'نئی جابز کے لیے آن لائن ہوں۔'),
                    action: lx('Go online', 'اتصل الآن', 'آن لائن ہوں'), actionIcon: Icons.power_settings_new_rounded,
                    onAction: () => setState(() => _online = true),
                  )
                else if (active.isNotEmpty)
                  for (final s in active) ...[
                    NextCard(
                      icon: jobIcons[jobNext(s.status).clamp(0, 5)],
                      title: jobTitle(jobNext(s.status)),
                      sub: routeOf(s.pickupCity, s.dropCity),
                      body: PictureSteps(icons: jobIcons, current: jobNext(s.status)),
                      action: lx('Open my job', 'افتح مهمتي', 'میری جاب کھولیں'), actionIcon: Icons.play_arrow_rounded,
                      onAction: () => _openJob(s.id),
                    ),
                    const SizedBox(height: 12),
                  ]
                else
                  NextCard(
                    icon: Icons.radar_rounded,
                    title: lx('Waiting for a job', 'بانتظار مهمة', 'جاب کا انتظار'),
                    sub: offers.isEmpty
                        ? lx('New jobs appear here. Pull down to refresh.', 'تظهر المهام الجديدة هنا. اسحب للتحديث.', 'نئی جابز یہاں آئیں گی۔ تازہ کرنے کے لیے نیچے کھینچیں۔')
                        : lx('Pick a job below.', 'اختر مهمة بالأسفل.', 'نیچے سے جاب چنیں۔'),
                    action: lx('Refresh', 'تحديث', 'تازہ کریں'), actionIcon: Icons.refresh_rounded,
                    onAction: reload,
                  ),

                if (_online && offers.isNotEmpty) ...[
                  SimpleTitle(lx('New jobs for you', 'مهام جديدة لك', 'آپ کے لیے نئی جابز'), Icons.work_rounded),
                  for (final s in offers) _OfferCard(s, busy: _accepting == s.id, onAccept: () => _accept(s, api)),
                ],

                if (pending > 0) ...[
                  SimpleTitle(lx('Your money', 'أموالك', 'آپ کے پیسے'), Icons.account_balance_wallet_rounded),
                  _MoneyCard(amount: pending, when: next),
                ],
                if (done.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    const Icon(Icons.emoji_events_rounded, color: simpleGold, size: 26),
                    const SizedBox(width: 8),
                    Flexible(child: Text(lx('${done.length} jobs delivered. Great work!', '${done.length} مهام مُسلّمة. عمل رائع!', '${done.length} جابز ڈیلیور۔ بہت خوب!'),
                        style: TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700, color: W.ink))),
                  ]),
                ],
                if (active.isNotEmpty && _online)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(6, 16, 6, 0),
                    child: InkWell(onTap: _loc.denied ? _loc.retry : null, child: Row(children: [
                      Icon(_loc.denied ? Icons.location_off_rounded : Icons.my_location_rounded, color: _loc.denied ? simpleRed : W.muted, size: 20),
                      const SizedBox(width: 8),
                      Expanded(child: Text(_loc.denied ? t('Location is off. Allow it so the shipper can follow the truck.') : t('Your location is shared with the shipper during the job.'),
                          style: TextStyle(color: W.muted, fontSize: 13.5))),
                    ])),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  String? _accepting;

  Future<void> _accept(Shipment s, dynamic api) async {
    try {
      final vehicles = (await api.myVehicles() as List<Vehicle>).where((v) => v.truckType == s.truckType).toList();
      if (!mounted) return;
      if (vehicles.isEmpty) {
        showError(context, Exception());
        return;
      }
      final v = vehicles.length == 1
          ? vehicles.first
          : await showModalBottomSheet<Vehicle>(
              context: context,
              builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
                ListTile(title: Text(t('Which truck?'), style: const TextStyle(fontWeight: FontWeight.w700))),
                for (final v in vehicles) ListTile(title: Text(v.plate), subtitle: Text(t(truckLabels[v.truckType] ?? v.truckType)), onTap: () => Navigator.pop(c, v)),
              ])),
            );
      if (v == null) return;
      setState(() => _accepting = s.id);
      await api.acceptJob(s.id, v.id);
      if (!mounted) return;
      await Celebrate.tick(context, lx('The job is yours!', 'المهمة لك!', 'جاب آپ کی ہے!'), icon: Icons.handshake_rounded);
      await _openJob(s.id);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _accepting = null);
    }
  }

  Future<void> _openJob(String id) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => JobScreen(id: id)));
    if (mounted) setState(() => _v++);
  }
}

/// A job offer: route, a few picture facts, the money in big numbers and one Accept button.
class _OfferCard extends StatelessWidget {
  final Shipment s;
  final bool busy;
  final VoidCallback onAccept;
  const _OfferCard(this.s, {required this.busy, required this.onAccept});
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: W.card, borderRadius: BorderRadius.circular(24), border: Border.all(color: W.line, width: 1.2)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text(routeOf(s.pickupCity, s.dropCity), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: W.ink))),
            Text(s.acceptedQuote == null ? '—' : omr(s.acceptedQuote!.carrierCost),
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: simpleGreen)),
          ]),
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 8, children: [
            Fact(Icons.event_rounded, whenLabel(s.pickupAt)),
            Fact(cargoIcons[s.cargoType] ?? Icons.inventory_2_rounded, '${cargoName(s.cargoType)} · ${tons(s.weightT)}'),
            if (s.distanceKm != null) Fact(Icons.route_rounded, kms(s.distanceKm!)),
          ]),
          const SizedBox(height: 14),
          BigButton(lx('Take this job', 'خذ هذه المهمة', 'یہ جاب لیں'), Icons.check_circle_rounded, onAccept, busy: busy, height: 58),
        ]),
      );
}

/// Money on the way, in one big number.
class _MoneyCard extends StatelessWidget {
  final double amount;
  final DateTime? when;
  const _MoneyCard({required this.amount, this.when});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [Color(0xFF176B43), Color(0xFF2E8C5C)]),
          borderRadius: BorderRadius.circular(24),
        ),
        child: Row(children: [
          Container(width: 56, height: 56, decoration: BoxDecoration(color: Colors.white.withValues(alpha: .18), shape: BoxShape.circle),
              child: const Icon(Icons.payments_rounded, color: Colors.white, size: 30)),
          const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(omr(amount), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Colors.white)),
            Text(when == null ? lx('Coming to you', 'في طريقها إليك', 'آپ کو مل رہے ہیں')
                : lx('Coming ${dayTime(when).split(' · ').first}', 'تصلك ${dayTime(when).split(' · ').first}', '${dayTime(when).split(' · ').first} کو ملیں گے'),
                style: TextStyle(fontSize: 15, color: Colors.white.withValues(alpha: .9), fontWeight: FontWeight.w600)),
          ])),
        ]),
      );
}
