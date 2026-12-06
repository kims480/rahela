import 'package:flutter_test/flutter_test.dart';
import 'package:wasl_mobile/api/models.dart';
import 'package:wasl_mobile/widgets/common.dart';

void main() {
  test('shipment model reads API json', () {
    final s = Shipment({
      'id': 'x', 'ref': 'WSL-1001', 'status': 'QUOTED', 'pickupCity': 'Barka', 'dropCity': 'Sohar',
      'pickupAddress': 'a', 'dropAddress': 'b', 'cargoType': 'STEEL', 'weightT': '18', 'truckType': 'FLATBED_12M',
      'quotes': [{'id': 'q', 'status': 'SENT', 'carrierCost': '220', 'price': '250', 'vat': '12.5', 'total': '262.5'}],
      'events': [],
    });
    expect(s.route, 'Barka → Sohar');
    expect(s.openQuote!.total, 262.5);
    expect(s.truckLabel, 'Flatbed 12 m');
  });
  test('money format', () => expect(omr(262.5), 'OMR 262.500'));
}
