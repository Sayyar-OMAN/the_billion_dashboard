/** Dashboard backend settings. Secrets come from environment variables (see .env.example). */
module.exports = {
  name: 'The Billion',
  currency: 'OMR',
  vatRate: 0.05,
  driverShare: 0.6,            // share of a completed trip paid to the driver (PLACEHOLDER — confirm)
  timezone: 'Asia/Muscat',
  get googleMapsKey() { return process.env.GOOGLE_MAPS_BROWSER_KEY || ''; },
  mapCenter: { lat: 23.5880, lng: 58.3829 }, // Muscat
  sessionHours: 12,
  // Other services
  fileServer: {
    get url() { return (process.env.FILE_SERVER_URL || 'http://127.0.0.1:5003').replace(/\/$/, ''); },
    get token() { return process.env.FILE_SERVER_TOKEN || ''; }
  },
  // The apps were built against the old dashboard address (port 4001). These paths are passed on to the new backends,
  // so the apps keep working without any change:  /api/rider/*, /api/public/* → passenger backend; /api/driver/* → driver backend.
  get passengerApi() { return (process.env.PASSENGER_API_URL || 'http://127.0.0.1:5001').replace(/\/$/, ''); },
  get driverApi() { return (process.env.DRIVER_API_URL || 'http://127.0.0.1:5002').replace(/\/$/, ''); }
};
