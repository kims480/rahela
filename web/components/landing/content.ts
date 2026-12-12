/** Landing page copy shared by the desktop page and the phone layout. Strings are English keys for t(). */
export const STEPS = [
  ['Request', 'Tell us the cargo, route, truck type and pickup time, any hour of the day. Add photos if it helps.'],
  ['Fixed-price quote', 'A dispatcher checks verified carriers near you and sends one clear price with VAT, arrival window and waiting rules.'],
  ['Track', 'Approve and follow every milestone: truck confirmed, loaded with photos, in transit, arrived.'],
  ['Proof & invoice', 'The receiver signs on the driver’s phone. You get the digital proof of delivery and the invoice at once.'],
];
/** The brand promise: Rahelah is the one you call, and it shows up. */
export const RESCUE = [
  ['24/7 dispatch desk', 'A real person answers day and night, on weekends and on Eid. Call, WhatsApp or book in the app.', 'support_agent'],
  ['Urgent trucks', 'Site waiting, line stopped, shipment stuck at the port? Mark it urgent and we find the nearest verified truck.', 'bolt'],
  ['Breakdown backup', 'If a truck breaks down on the way, we arrange a replacement and move your cargo, and keep you posted.', 'car_crash'],
  ['With you until delivery', 'One named dispatcher follows your load from pickup to signature and steps in if anything slips.', 'shield_with_heart'],
];
export const SHIPPER = [
  ['Confirmed arrival windows', 'No more calling around to find out when a truck will come.'],
  ['One request, vetted carriers', 'Every carrier is checked for CR, Naql card and insurance before taking a job.'],
  ['No surprise charges', 'Waiting time, cancellation and loading rules are published with every quote.'],
  ['A named dispatcher', 'One person who owns your shipment and escalates if anything slips.'],
];
export const CARRIER = [
  ['Steady B2B loads', 'Recurring industrial and construction freight, plus return loads on your routes.'],
  ['Paid within 7 days', 'Payment scheduled within seven days of a signed proof of delivery.'],
  ['Less paperwork', 'Digital job cards, photos, signatures and payout statements in one app.'],
  ['No joining fee', 'Free to join while we build volume across Oman.'],
];

export const STATS: [number, string, string, string][] = [
  [24, '/7', 'dispatch desk, every day of the year', 'support_agent'],
  [11, '', 'governorates covered', 'map'],
  [7, ' days', 'from proof of delivery to carrier payout', 'payments'],
  [100, '%', 'digital proof of delivery', 'draw'],
];
export const FLEET = [
  { name: 'Pickup truck', cap: '1.5 t', icon: 'airport_shuttle', use: 'Urgent parts, pallets and small site deliveries inside cities.' },
  { name: 'Dyna', cap: '7 t', icon: 'local_shipping', use: 'Building materials, steel, pipes and palletised goods between cities.' },
  { name: 'Car carrier', cap: '20 t', icon: 'directions_car', use: 'Dealer and fleet vehicle moves, and recovering vehicles, up to 4 cars per trip.' },
];
export const STEP_ICONS = ['edit_note', 'request_quote', 'route', 'task_alt'];
export const SHIP_ICONS = ['schedule', 'verified_user', 'price_check', 'support_agent'];
export const CARR_ICONS = ['inventory_2', 'payments', 'phone_iphone', 'handshake'];

