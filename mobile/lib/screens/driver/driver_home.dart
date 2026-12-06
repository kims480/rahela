import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/models.dart';
import '../../i18n.dart';
import '../../session.dart';
import '../../theme.dart';
import '../../widgets/common.dart';
import 'job_screen.dart';
import '../../location_reporter.dart';
import '../notifications_screen.dart';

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

  @override
  Widget build(BuildContext context) {
    final session = context.watch<Session>();
    final api = session.api;
    return Scaffold(
      backgroundColor: W.navyDark,
      body: SafeArea(
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 16, 12, 12),
            child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const BrandMark(suffix: 'driver'),
                Text('${session.name} · ${session.companyName}', style: const TextStyle(color: Color(0xFF9FB3C0), fontSize: 12)),
              ])),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 36),
                    backgroundColor: _online ? W.amber : const Color(0xFF2A4556), foregroundColor: _online ? W.onAmber : const Color(0xFF9FB3C0)),
                onPressed: () => setState(() => _online = !_online),
                child: Text(_online ? 'Online' : 'Offline'),
              ),
              NotificationBell(key: ValueKey('bell$_v')),
              PopupMenuButton<String>(
                iconColor: Colors.white,
                onSelected: (v) => v == 'out' ? session.signOut() : setState(L.toggle),
                itemBuilder: (_) => [
                  PopupMenuItem(value: 'lang', child: Text(L.isAr ? 'English' : 'العربية')),
                  PopupMenuItem(value: 'out', child: Text(t('Sign out'))),
                ],
              ),
            ]),
          ),
          Expanded(
            child: Loader<Map<String, List<Shipment>>>(
              key: ValueKey(_v),
              load: api.driverJobs,
              builder: (context, jobs, reload) {
                _syncLocation(jobs['active']!.isNotEmpty);
                return RefreshIndicator(
                onRefresh: reload,
                child: ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), children: [
                  _earnings(jobs['done']!),
                  if (jobs['active']!.isNotEmpty) ...[
                    _title(t('Active job')),
                    for (final s in jobs['active']!) _activeCard(s),
                  ],
                  _title(t('Offers')),
                  if (!_online)
                    const Text('Go online to receive job offers.', style: TextStyle(color: Color(0xFF9FB3C0)))
                  else if (jobs['offers']!.isEmpty)
                    const Text('No offers right now. Pull down to refresh.', style: TextStyle(color: Color(0xFF9FB3C0)))
                  else
                    for (final s in jobs['offers']!) _offerCard(s, api),
                  if (jobs['active']!.isNotEmpty && _online)
                    Padding(
                      padding: const EdgeInsets.only(top: 16),
                      child: Text(_loc.denied ? 'Location is off. Allow location so the shipper can follow the truck.' : 'Sharing your location with the shipper during active jobs.',
                          style: const TextStyle(color: Color(0xFF9FB3C0), fontSize: 12)),
                    ),
                ]),
              );
              },
            ),
          ),
        ]),
      ),
    );
  }

  Widget _title(String s) => Padding(
      padding: const EdgeInsets.only(top: 18, bottom: 10),
      child: Text(s, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 15)));

  Widget _earnings(List<Shipment> done) {
    double week = 0;
    DateTime? next;
    for (final s in done) {
      final p = s.raw['payout'];
      if (p == null) continue;
      final when = DateTime.tryParse(p['scheduledOn'])?.toLocal();
      if (p['status'] == 'SCHEDULED') {
        week += double.parse('${p['amount']}');
        if (when != null && (next == null || when.isBefore(next))) next = when;
      }
    }
    Widget tile(String k, String v, String sub) => Expanded(
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: const Color(0xFF182F3D), borderRadius: BorderRadius.circular(14)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(k, style: const TextStyle(color: Color(0xFF9FB3C0), fontSize: 12)),
              Text(v, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w600)),
              Text(sub, style: const TextStyle(color: Color(0xFF9FB3C0), fontSize: 12)),
            ]),
          ),
        );
    return Row(children: [
      tile('Pending payout', omr(week), '${done.length} trips completed'),
      const SizedBox(width: 10),
      tile('Next payout', next == null ? '—' : dayTime(next).split(' · ').first, 'within 7 days of POD'),
    ]);
  }

  Widget _offerCard(Shipment s, dynamic api) {
    final q = s.acceptedQuote;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${s.ref} · ${dayTime(s.pickupAt)}', style: const TextStyle(fontSize: 12, color: W.muted)),
          const SizedBox(height: 6),
          Text(s.route, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
          Text('${s.cargoLabel} ${s.weightT.toStringAsFixed(0)} t · ${s.truckLabel}${s.distanceKm != null ? ' · ${s.distanceKm} km' : ''}',
              style: const TextStyle(fontSize: 13, color: W.muted)),
          const Divider(height: 24),
          Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('You receive', style: TextStyle(fontSize: 11, color: W.muted)),
              Text(q == null ? '—' : omr(q.carrierCost), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            ])),
            FilledButton(
              style: amberButton().copyWith(minimumSize: const WidgetStatePropertyAll(Size(110, 44))),
              onPressed: () => _accept(s, api),
              child: Text(t('Accept')),
            ),
          ]),
        ]),
      ),
    );
  }

  Widget _activeCard(Shipment s) => Card(
        margin: const EdgeInsets.only(bottom: 12),
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          title: Text(s.route, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
          subtitle: Text('${s.ref} · ${statusLabels[s.status]}'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => _openJob(s.id),
        ),
      );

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
                const ListTile(title: Text('Which truck?', style: TextStyle(fontWeight: FontWeight.w700))),
                for (final v in vehicles) ListTile(title: Text(v.plate), subtitle: Text(truckLabels[v.truckType]!), onTap: () => Navigator.pop(c, v)),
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
