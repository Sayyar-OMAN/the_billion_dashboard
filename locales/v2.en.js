module.exports = {
  nav: { routes: 'City-to-city routes', promos: 'Promotions', accounts: 'Business accounts', messages: 'Messages', settings: 'Settings' },
  fleet: { changePhoto: 'Change photo', addPhoto: 'Add a photo of the car', photoHint: 'JPG, PNG or WebP. Side or three-quarter view looks best.', edit: 'Edit car', color: 'Colour', seats: 'Seats', serviceDue: 'Next service at (km)', saved: 'Car saved', photoSaved: 'Photo updated' },
  docType: { licence: 'Driving licence', id: 'ID card', permit: 'Chauffeur permit', insurance: 'Car insurance', registration: 'Car registration (Mulkiya)' },
  customers: { app: 'App', hasApp: 'App account', tempPw: 'Temporary password', verify: 'Confirm identity', tempPrompt: 'New temporary password for {name} (at least 8 characters). Tell it to the customer by phone after confirming who they are:', tempDone: 'Temporary password set' },
  drivers: { docsReview: 'Documents to review', docsReviewSub: 'Uploaded by drivers from the driver app. Approving updates the expiry date.', expires: 'expires', approve: 'Approve', reject: 'Reject', app: 'Driver app', appNote: 'Drivers sign in to the driver app with their mobile and PIN.', pinSet: 'PIN set', pinDefault: 'Default PIN (last 4 digits)', lastSeen: 'Last seen', edit: 'Edit driver', licence: 'Driving licence expires', permit: 'Chauffeur permit expires', pin: 'Driver app PIN (optional)', newPin: 'New app PIN', pinHelp: 'Leave the PIN empty to keep the current one. Documents expiring within 30 days are flagged.' },
  messages: { title: 'Messages', sub: 'Sent from the contact form on the website.', total: 'Messages', open: 'To handle', done: 'Handled', empty: 'No messages yet. They arrive here when the website sync is on.', reply: 'Reply', handled: 'Handled', markHandled: 'Mark as handled' },
  settings: { password: 'Change password', current: 'Current password', new: 'New password', confirm: 'Confirm new password', rule: 'At least 10 characters.', saved: 'Password changed', system: 'System', signedIn: 'Signed in as', share: 'Driver share per trip', vat: 'VAT', sync: 'Website sync', syncOff: 'Off — set WEBSITE_URL in .env', timezone: 'Time zone', configNote: 'These values are set in config/app.js and .env.' },
  drawer: { pickupMap: 'Pickup on map', dropoffMap: 'Drop-off on map', liveLocation: 'Live location' },
  steps: { accepted: 'Accepted', on_way: 'On the way', arrived: 'Arrived, holding name sign', on_board: 'Passenger on board', completed: 'Completed' },
  saved: 'Saved',
  group: { operations: 'Operations', business: 'Business', setup: 'Setup' },
  routes: {
    title: 'Fixed-price routes', sub: 'Shown on the website and in the app as “City-to-city rides”.',
    kRoutes: 'Routes', kLive: '{n} live', kTrips: 'City-to-city trips', kRevenue: 'City-to-city revenue',
    route: 'Route', km: 'Distance (km)', time: 'Drive time (h)', trips: 'Trips', from: 'From', to: 'To', add: 'Add route',
    hint: 'Tip: enter the distance and the class prices fill in from the per-km rates in Services & pricing. You can change them before saving.'
  },
  promos: {
    title: 'Promotion codes', sub: 'Customers enter these at checkout on the website and in the app.',
    kTotal: 'Codes', kActive: 'Active now', kRedeemed: 'Times redeemed',
    code: 'Code', discount: 'Discount', applies: 'Applies to', used: 'Used', expires: 'Expires', type: 'Type', value: 'Value', maxUses: 'Max uses (0 = unlimited)', note: 'Internal note',
    percent: 'Percent (%)', fixed: 'Fixed (OMR)', all: 'All services', add: 'Create code',
    state: { active: 'Active', paused: 'Paused', expired: 'Expired', full: 'Used up' },
    hint: 'The website and apps check a code with GET /api/public/promo/CODE?service=transfer&amount=32'
  },
  accounts: {
    title: 'Business accounts', sub: 'Companies that book for their staff and guests, billed monthly.',
    kAccounts: 'Accounts', kActive: '{n} active', kMonth: 'Spend this month', kUnbilled: 'To invoice', kNext: 'Next invoice run',
    company: 'Company', bookers: 'Bookers', billing: 'Billing', discount: 'Discount', trips: 'Trips', month: 'This month (OMR)', credit: 'Credit limit', email: 'Billing email', booker: 'Main booker',
    monthly: 'Monthly invoice', per_trip: 'Per trip', active: 'Active', paused: 'Paused', add: 'Add account'
  }
};
