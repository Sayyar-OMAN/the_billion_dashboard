-- The Billion — main database (shared by the website/passenger backend, the driver backend and the dashboard backend).
-- Times are stored in UTC (DATETIME(3)); Muscat is UTC+4 all year (no daylight saving).
-- Run through `npm run db:setup` (creates the database only if its name ends with _staging and it does not exist yet).

CREATE TABLE IF NOT EXISTS meta (
  k VARCHAR(40) PRIMARY KEY,
  v VARCHAR(200) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password VARCHAR(200) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'staff',
  session_v INT NOT NULL DEFAULT 0,   -- part of every session cookie; +1 on sign-out / password change ends all earlier sessions
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chauffeur classes (website "Choose class", dashboard pricing). one_way = airport / one-way price.
CREATE TABLE IF NOT EXISTS transfer_classes (
  id VARCHAR(30) PRIMARY KEY,
  name JSON NOT NULL,              -- {"en":..,"ar":..}
  model JSON NOT NULL,             -- {"en":"E-Class or similar","ar":..}
  cars VARCHAR(40) NOT NULL,       -- "E-Class"
  seats TINYINT NOT NULL DEFAULT 3,
  bags TINYINT NOT NULL DEFAULT 2,
  one_way DECIMAL(10,3) NOT NULL,
  hourly DECIMAL(10,3) NOT NULL,
  per_km DECIMAL(10,3) NOT NULL DEFAULT 0,
  free_wait SMALLINT NOT NULL DEFAULT 60,
  img VARCHAR(60) NOT NULL DEFAULT '',     -- stock photo shipped with the website (/img/<img>.webp)
  photo VARCHAR(300) NOT NULL DEFAULT '',  -- photo uploaded on the dashboard (file server URL); empty → the stock photo
  sort_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rental_cars (
  id VARCHAR(30) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  type JSON NOT NULL,
  year SMALLINT NOT NULL,
  seats TINYINT NOT NULL,
  bags TINYINT NOT NULL,
  per_day DECIMAL(10,3) NOT NULL,
  week DECIMAL(10,3) NOT NULL,      -- price per day when renting 7 days or more
  deposit DECIMAL(10,3) NOT NULL DEFAULT 0,
  img VARCHAR(60) NOT NULL DEFAULT '',     -- stock photo shipped with the website (/img/<img>.webp)
  photo VARCHAR(300) NOT NULL DEFAULT '',  -- photo uploaded on the dashboard (file server URL); empty → the stock photo
  sort_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS airport_services (
  id VARCHAR(30) PRIMARY KEY,
  name JSON NOT NULL,
  descr JSON NOT NULL,
  icon VARCHAR(40) NOT NULL DEFAULT '',
  img VARCHAR(60) NOT NULL DEFAULT '',
  price DECIMAL(10,3) NOT NULL,
  live TINYINT(1) NOT NULL DEFAULT 1,
  sort_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fleet
CREATE TABLE IF NOT EXISTS cars (
  id VARCHAR(40) PRIMARY KEY,
  model VARCHAR(60) NOT NULL,
  car_use ENUM('first','business','van','rental') NOT NULL,
  plate VARCHAR(12) NOT NULL UNIQUE,
  km INT NOT NULL DEFAULT 0,
  year SMALLINT NOT NULL,
  color VARCHAR(20) NOT NULL DEFAULT '',
  seats TINYINT NOT NULL DEFAULT 3,
  status ENUM('available','in_use','maintenance') NOT NULL DEFAULT 'available',
  service_due_km INT NOT NULL DEFAULT 10000,
  service_note VARCHAR(40) NOT NULL DEFAULT '',
  photo VARCHAR(300) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS drivers (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  phone_key CHAR(8) NOT NULL,       -- last 8 digits, for sign-in
  status ENUM('available','on_trip','off') NOT NULL DEFAULT 'off',
  car_id VARCHAR(40) NULL,
  rating DECIMAL(4,3) NOT NULL DEFAULT 5,
  trips_week INT NOT NULL DEFAULT 0,
  docs ENUM('valid','expiring') NOT NULL DEFAULT 'valid',
  doc_note VARCHAR(40) NOT NULL DEFAULT '',
  distance_km DECIMAL(6,1) NOT NULL DEFAULT 10,
  licence_expiry DATE NULL,
  permit_expiry DATE NULL,
  pin VARCHAR(200) NULL,            -- scrypt hash; NULL = last 4 digits of the mobile
  loc_lat DECIMAL(9,6) NULL,
  loc_lng DECIMAL(9,6) NULL,
  loc_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_driver_phone (phone_key),
  KEY ix_driver_car (car_id),
  CONSTRAINT fk_driver_car FOREIGN KEY (car_id) REFERENCES cars(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Photos uploaded from the driver app (the image itself lives on the file storage server)
CREATE TABLE IF NOT EXISTS driver_documents (
  driver_id VARCHAR(40) NOT NULL,
  type ENUM('licence','id','permit','insurance','registration') NOT NULL,
  file_id VARCHAR(64) NULL,
  expiry DATE NULL,
  status ENUM('pending','valid','rejected') NOT NULL DEFAULT 'pending',
  uploaded_at DATETIME(3) NULL,
  reviewed_at DATETIME(3) NULL,
  PRIMARY KEY (driver_id, type),
  CONSTRAINT fk_doc_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Customers = passengers (website guests and app accounts)
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  mobile_key VARCHAR(8) NOT NULL,   -- last 8 digits
  email VARCHAR(120) NOT NULL DEFAULT '',
  type ENUM('private','corporate','guest') NOT NULL DEFAULT 'private',
  lang ENUM('en','ar') NOT NULL DEFAULT 'en',
  past_bookings INT NOT NULL DEFAULT 0,
  past_spent DECIMAL(12,3) NOT NULL DEFAULT 0,
  password VARCHAR(200) NULL,       -- app account (scrypt)
  verified TINYINT(1) NULL,         -- NULL = never asked, 0 = waiting for staff, 1 = confirmed
  app_since DATETIME(3) NULL,
  places JSON NULL,
  prefs JSON NULL,
  source VARCHAR(20) NOT NULL DEFAULT '',
  closed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_customer_mobile (mobile_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  ref VARCHAR(16) PRIMARY KEY,
  service ENUM('transfer','hourly','city','rental','airport') NOT NULL,
  label VARCHAR(20) NOT NULL,
  customer_id VARCHAR(40) NOT NULL,
  pickup_at DATETIME(3) NOT NULL,
  pickup VARCHAR(200) NOT NULL DEFAULT '',
  dropoff VARCHAR(200) NOT NULL DEFAULT '',
  pickup_geo JSON NULL,
  dropoff_geo JSON NULL,
  flight VARCHAR(12) NOT NULL DEFAULT '',
  class_id VARCHAR(30) NOT NULL DEFAULT '',
  car_id VARCHAR(30) NOT NULL DEFAULT '',     -- rental car (rental_cars.id)
  vehicle VARCHAR(60) NOT NULL DEFAULT '',
  hours SMALLINT NULL,
  days SMALLINT NULL,
  passengers SMALLINT NULL,
  rent_from DATE NULL,
  rent_to DATE NULL,
  extras JSON NULL,                           -- airport services added to a transfer / chosen airport services
  driver_id VARCHAR(40) NULL,
  status ENUM('awaiting','assigned','confirmed','on_way','completed','cancelled') NOT NULL DEFAULT 'awaiting',
  trip_step VARCHAR(20) NULL,
  trip_times JSON NULL,
  amount DECIMAL(12,3) NOT NULL DEFAULT 0,
  refund DECIMAL(12,3) NOT NULL DEFAULT 0,
  price JSON NULL,                            -- {currency, lines, subtotal, vat, total} from the website quote
  method VARCHAR(20) NOT NULL DEFAULT 'card',
  card VARCHAR(8) NOT NULL DEFAULT '',
  pay_status ENUM('paid','pending','invoice','refunded') NOT NULL DEFAULT 'pending',
  source VARCHAR(20) NOT NULL DEFAULT 'website',
  lang ENUM('en','ar') NOT NULL DEFAULT 'en',
  notes VARCHAR(600) NOT NULL DEFAULT '',
  contact_email VARCHAR(120) NOT NULL DEFAULT '',
  no_show TINYINT(1) NOT NULL DEFAULT 0,
  no_show_amount DECIMAL(12,3) NOT NULL DEFAULT 0,
  cancel_reason VARCHAR(30) NOT NULL DEFAULT '',
  cancelled_by VARCHAR(20) NOT NULL DEFAULT '',
  rating_stars TINYINT NULL,
  rating_comment VARCHAR(500) NOT NULL DEFAULT '',
  rated_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_booking_pickup (pickup_at),
  KEY ix_booking_status (status),
  KEY ix_booking_driver (driver_id),
  KEY ix_booking_customer (customer_id),
  KEY ix_booking_created (created_at),
  CONSTRAINT fk_booking_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_booking_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Jobs a driver declined in the app (not offered to that driver again)
CREATE TABLE IF NOT EXISTS booking_declines (
  ref VARCHAR(16) NOT NULL,
  driver_id VARCHAR(40) NOT NULL,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (ref, driver_id),
  CONSTRAINT fk_decline_booking FOREIGN KEY (ref) REFERENCES bookings(ref) ON DELETE CASCADE,
  CONSTRAINT fk_decline_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Card payments made on the website checkout (/pay/:ref) — demo mode until a gateway is connected
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ref VARCHAR(16) NOT NULL UNIQUE,
  amount DECIMAL(12,3) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'OMR',
  method VARCHAR(20) NOT NULL DEFAULT 'card',
  mode VARCHAR(10) NOT NULL DEFAULT 'demo',
  paid_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_payment_booking FOREIGN KEY (ref) REFERENCES bookings(ref) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Driver payouts recorded on the Payments page
CREATE TABLE IF NOT EXISTS payouts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  amount DECIMAL(12,3) NOT NULL,
  trips INT NOT NULL DEFAULT 0,
  by_user VARCHAR(120) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Inbox: website contact form, driver document uploads, SOS, password-reset requests
CREATE TABLE IF NOT EXISTS messages (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  mobile VARCHAR(30) NOT NULL DEFAULT '',
  email VARCHAR(120) NOT NULL DEFAULT '',
  interests JSON NULL,
  message TEXT NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'website',
  done TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_message_done (done, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  type VARCHAR(20) NOT NULL,
  text VARCHAR(300) NOT NULL,
  KEY ix_activity_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- City-to-city fixed routes
CREATE TABLE IF NOT EXISTS routes (
  id VARCHAR(40) PRIMARY KEY,
  from_city VARCHAR(40) NOT NULL,
  to_city VARCHAR(40) NOT NULL,
  km INT NOT NULL,
  hours DECIMAL(5,1) NOT NULL DEFAULT 0,
  live TINYINT(1) NOT NULL DEFAULT 1,
  prices JSON NOT NULL,             -- {"business":..,"first":..,"van":..}
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS promos (
  code VARCHAR(20) PRIMARY KEY,
  kind ENUM('percent','fixed') NOT NULL,
  value DECIMAL(10,3) NOT NULL,
  applies_to ENUM('all','transfer','hourly','city','rental','airport') NOT NULL DEFAULT 'all',
  max_uses INT NOT NULL DEFAULT 0,
  used INT NOT NULL DEFAULT 0,
  expires DATE NULL,
  live TINYINT(1) NOT NULL DEFAULT 1,
  note VARCHAR(60) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Business accounts (monthly invoicing)
CREATE TABLE IF NOT EXISTS accounts (
  id VARCHAR(40) PRIMARY KEY,
  customer_id VARCHAR(40) NOT NULL,
  name VARCHAR(80) NOT NULL,
  contact VARCHAR(30) NOT NULL,
  email VARCHAR(120) NOT NULL DEFAULT '',
  billing ENUM('monthly','per_trip') NOT NULL DEFAULT 'monthly',
  credit_limit DECIMAL(12,3) NOT NULL DEFAULT 0,
  discount DECIMAL(5,2) NOT NULL DEFAULT 0,
  bookers JSON NULL,
  status ENUM('active','paused') NOT NULL DEFAULT 'active',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_account_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- one-time codes for riders (WhatsApp / email): only an HMAC of the code is kept
CREATE TABLE IF NOT EXISTS otp_codes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  customer_id VARCHAR(40) NOT NULL,
  purpose ENUM('verify','reset') NOT NULL,
  channel ENUM('whatsapp','email') NOT NULL,
  code_hash CHAR(64) NOT NULL,
  attempts TINYINT NOT NULL DEFAULT 0,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_otp_customer (customer_id, purpose, created_at),
  CONSTRAINT fk_otp_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Phones that get push notifications (Firebase Cloud Messaging): registered by the passenger and driver apps after
-- sign-in. One token belongs to one person at a time (signing in as someone else on the same phone moves it).
CREATE TABLE IF NOT EXISTS devices (
  token VARCHAR(255) PRIMARY KEY,
  owner ENUM('rider','driver') NOT NULL,
  owner_id VARCHAR(40) NOT NULL,
  platform VARCHAR(10) NOT NULL DEFAULT '',
  lang ENUM('en','ar') NOT NULL DEFAULT 'en',
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_device_owner (owner, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Messages sent about a booking (written by the website backend's message sender, shown in the booking drawer).
-- One row per booking + event + person, so nothing is ever sent twice. event: booked | driver:<driver id> | on_way |
-- arrived | completed | cancelled (passenger) · offer | assigned | removed | cancelled (driver). result: per channel.
CREATE TABLE IF NOT EXISTS notices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  ref VARCHAR(16) NOT NULL,
  event VARCHAR(60) NOT NULL,
  target VARCHAR(50) NOT NULL,      -- 'customer' or 'driver:<id>'
  result JSON NULL,                 -- {"email": "sent", "push": "no device", "whatsapp": "not set up"} / {"skipped": "..."}
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at DATETIME(3) NULL,
  UNIQUE KEY uq_notice (ref, event, target),
  KEY ix_notice_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
