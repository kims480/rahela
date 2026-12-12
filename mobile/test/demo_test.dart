import 'package:flutter_test/flutter_test.dart';
import 'package:wasl_mobile/api/api_client.dart';
import 'fake_backend.dart';

void main() {
  test('demo shipper can approve a quote and create a request', () async {
    final api = Api();
    api.useClient(DemoBackend('SHIPPER').client);
    final list = await api.myShipments();
    final quoted = list.firstWhere((s) => s.status == 'QUOTED');
    final booked = await api.acceptQuote(quoted.id);
    expect(booked.status, 'BOOKED');
    final created = await api.createShipment({
      'pickupAddress': 'Plot 1', 'pickupCity': 'Muscat', 'dropAddress': 'Gate 2', 'dropCity': 'Sohar',
      'cargoType': 'STEEL', 'weightT': 12.0, 'truckType': 'CAR_CARRIER', 'pickupAt': DateTime.now().add(const Duration(days: 1)).toUtc().toIso8601String(), 'photoUrls': [],
    });
    expect(created.status, 'REQUESTED');
    final inv = await api.invoices();
    final open = inv.firstWhere((i) => i['status'] != 'PAID');
    expect((await api.payInvoice(open['id'], 'card'))['status'], 'SUCCEEDED');
    expect((await api.summary())['loadsThisMonth'], isA<int>());
    expect((await api.notifications())['items'], isNotEmpty);
  });

  test('demo driver can accept an offer and deliver', () async {
    final api = Api()..useClient(DemoBackend('DRIVER').client);
    final jobs = await api.driverJobs();
    expect(jobs['active'], isNotEmpty);
    final offer = jobs['offers']!.first;
    expect(offer.acceptedQuote?.total, 0); // customer price hidden from carriers
    final v = (await api.myVehicles()).firstWhere((v) => v.truckType == offer.truckType);
    var s = await api.acceptJob(offer.id, v.id);
    expect(s.status, 'ASSIGNED');
    for (final st in ['EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF']) {
      s = await api.milestone(s.id, st, photos: st == 'LOADED' ? ['/uploads/x.jpg'] : null);
    }
    s = await api.pod(s.id, receivedBy: 'Salim');
    expect(s.status, 'DELIVERED');
  });

  test('driver can hand a job back, and damage at delivery opens a dispute', () async {
    final api = Api()..useClient(DemoBackend('DRIVER').client);
    var jobs = await api.driverJobs();
    final offers = jobs['offers']!;
    final vehicles = await api.myVehicles();
    var s = await api.acceptJob(offers.first.id, vehicles.firstWhere((v) => v.truckType == offers.first.truckType).id);
    s = await api.milestone(s.id, 'EN_ROUTE');
    expect(s.status, 'EN_ROUTE');
    expect(s.isActive, isTrue);
    s = await api.declineJob(s.id, 'Truck needs a new tyre');
    expect(s.status, 'BOOKED');
    expect(s.driverName, isNull);

    final active = (await api.driverJobs())['active']!.first;
    s = active;
    for (final st in ['EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF']) {
      final i = ['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'].indexOf(s.status);
      if (['ASSIGNED', 'EN_ROUTE', 'AT_PICKUP', 'LOADED', 'IN_TRANSIT', 'AT_DROPOFF'].indexOf(st) <= i) continue;
      s = await api.milestone(s.id, st, photos: st == 'LOADED' ? ['/uploads/x.jpg'] : null);
    }
    await api.reportIncident(s.id, type: 'DELAY', description: 'Traffic at Barka roundabout');
    s = await api.pod(s.id, receivedBy: 'Salim', damageNote: 'One pallet cracked');
    expect(s.status, 'DISPUTED');
    expect(s.incidents.length, 2);
    expect(s.incidents.where((i) => i.dispute).single.typeLabel, 'Damaged goods');
  });
}
