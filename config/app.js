/** Dashboard settings. Secrets come from environment variables (see .env.example). */
module.exports = {
  name: 'The Billion',
  currency: 'OMR',
  vatRate: 0.05,
  driverShare: 0.6,
  // Operations line shown in the driver app (Help, SOS). PLACEHOLDER — set OPS_PHONE / OPS_WHATSAPP in .env
  opsPhone: process.env.OPS_PHONE || '+968 96706667',
  opsWhatsapp: process.env.OPS_WHATSAPP || '96896706667',            // share of a completed transfer paid to the driver (PLACEHOLDER — confirm)
  timezone: 'Asia/Muscat',
  // Google Maps JavaScript API key for the Dispatch map (empty = drawn map)
  get googleMapsKey() { return process.env.GOOGLE_MAPS_BROWSER_KEY || ''; },
  mapCenter: { lat: 23.5880, lng: 58.3829 }, // Muscat
  sessionHours: 12,
  // Pull bookings made on the website (thebillion-website → GET /api/admin/bookings)
  website: {
    url: process.env.WEBSITE_URL || '',            // e.g. https://thebillion.om
    token: process.env.WEBSITE_ADMIN_TOKEN || '',  // same value as ADMIN_TOKEN on the website
    everySeconds: 15
  }
};
