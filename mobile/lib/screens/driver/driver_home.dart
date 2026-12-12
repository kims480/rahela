import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/calm.dart';
import '../../widgets/common.dart';
import '../../widgets/dash.dart';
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
  late final LocationReporter _loc = LocationReporter(context.read<Session>().api);

  @override
  void dispose() {
    _loc.stop();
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

  static const _nextLabel = {
    'ASSIGNED': 'Head to pickup',
    'AT_PICKUP': 'Load and photograph',
    'LOADED': 'Start the trip',
    'IN_TRANSIT': 'Arrive at drop-off',
    'AT_DROPOFF': 'Get the signature',
  };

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
                demo: session.isDemo,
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
                kpis: [
                  Kpi(Icons.local_shipping_outlined, '${active.length}', t('Job in hand'), onTap: active.isEmpty ? null : () => _openJob(active.first.id)),
                  Kpi(Icons.assignment_outlined, '${offers.length}', t('Offers'), accent: offers.isNotEmpty),
                  Kpi(Icons.verified_outlined, '${done.length}', t('Delivered jobs')),
                  Kpi(Icons.payments_outlined, pending == 0 ? '0' : pending.toStringAsFixed(0), t('Payout due, OMR')),
                ],
              ),
              children: [
                if (pending > 0)
                  QuietLine(lx('${omr(pending)} payout scheduled${next == null ? '' : ' for ${dayTime(next).split(' · ').first}'}', '${omr(pending)} مجدولة للدفع${next == null ? '' : ' ${dayTime(next).split(' · ').first}'}', '${omr(pending)} کی ادائیگی شیڈول${next == null ? '' : ' ${dayTime(next).split(' · ').first}'}')),
                if (pending > 0) const SizedBox(height: 10),

                // Focus: the job in hand, with its next step as the button.
                if (active.isNotEmpty)
                  for (final s in active) ...[
                    LiveShipmentsCard(title: t('Your job on the road'), live: [s], onOpen: (s) => _openJob(s.id)),
                    const SizedBox(height: 12),
                    FocusBlock(
                      lead: t('Now'), leadTail: s.plate,
                      rows: [
                        Row2(icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route,
                            sentence: shipmentSentence(s), onTap: () => _openJob(s.id)),
                      ],
                      primary: t(_nextLabel[s.status] ?? 'Open job'),
                      onPrimary: () => _openJob(s.id),
                    ),
                    const SizedBox(height: 12),
                  ]
                else
                  FocusBlock(
                    leadColor: W.muted,
                    lead: _online ? t('Waiting for your next job') : t('You are offline'),
                    rows: [
                      Padding(padding: const EdgeInsets.fromLTRB(20, 6, 20, 4), child: Text(
                        _online ? t('New offers appear below. Pull down to refresh.') : t('Go online to receive job offers.'),
                        style: TextStyle(color: W.ink, fontSize: 15))),
                    ],
                  ),

                if (_online) ...[
                  DashSection(offers.isEmpty ? t('No offers right now') : t('Offers')),
                  if (offers.isNotEmpty)
                    Group(children: [
                      for (final s in offers)
                        Row2(
                          icon: Icons.local_shipping_outlined, iconColor: W.navy, title: s.route,
                          sentence: '${whenLabel(s.pickupAt)} · ${s.cargoLabel} ${s.weightT.toStringAsFixed(0)} t${s.distanceKm != null ? ' · ${s.distanceKm} km' : ''}',
                          trailingWidget: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                            Text(s.acceptedQuote == null ? '—' : omr(s.acceptedQuote!.carrierCost),
                                style: TextStyle(color: W.ink, fontWeight: FontWeight.w700)),
                            InkWell(onTap: () => _accept(s, api), child: Padding(padding: const EdgeInsets.only(top: 4),
                                child: Text(t('Accept'), style: TextStyle(color: W.navy, fontWeight: FontWeight.w700, fontSize: 15)))),
                          ]),
                        ),
                    ]),
                ],
                if (active.isNotEmpty && _online)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(6, 16, 6, 0),
                    child: Text(_loc.denied ? t('Location is off. Allow it so the shipper can follow the truck.') : t('Your location is shared with the shipper during the job.'),
                        style: TextStyle(color: W.muted, fontSize: 13)),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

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
      await api.acceptJob(s.id, v.id);
      await _openJob(s.id);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _openJob(String id) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => JobScreen(id: id)));
    if (mounted) setState(() => _v++);
  }
}
