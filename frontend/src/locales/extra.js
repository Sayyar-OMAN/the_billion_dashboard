// A few texts the React version needs that the EJS pages did not have (merged into t('v2.…')).
export default {
  en: {
    trip: { dropoffOnly: 'Drop-off only (no pickup point)', noRoute: 'No road route found: straight line shown', mapFailed: 'Google Maps could not be loaded.',
      carOnMap: 'car on the map', openGoogle: 'Open in Google Maps' },
    near: {
      title: 'Drivers for this booking', busy: 'Busy then ({ref})', docs: 'Licence or permit ends before this trip', online: 'Online', onTrip: 'On a trip', offline: 'Offline',
      from: '{km} km from the pickup', seen: 'seen {ago}', noLoc: 'No location yet (sent from the app during trips)',
      now: 'just now', minAgo: '{n} min ago', hAgo: '{n} h ago', dAgo: '{n} days ago',
      route: 'Route {km} km · about {min} min', routing: 'Finding the route…', noPoint: 'No map point for this pickup', pickupOnly: 'Pickup only (no drop-off point)'
    },
    drawer: { changeDriver: 'Change driver', changeTo: 'Change', removeDriver: 'Remove driver',
      confirmRemove: 'Remove the driver from this booking? It goes back to waiting for a driver.', confirmDone: 'Mark this trip as completed?' },
    fleet: { removePhoto: 'Use the stock photo' },
    customers: { verifyConfirm: 'Have you confirmed this person owns the mobile number? Their earlier bookings will show in the app.', tempPwTitle: 'Temporary password' },
    leave: 'You have unsaved changes. Leave this page?',
    pricingEdit: {
      classTitle: 'Edit class', carTitle: 'Edit car', nameEn: 'Name in English', nameAr: 'Name in Arabic', name: 'Name',
      seats: 'Passengers', bags: 'Bags', seatsBags: '{seats} passengers · {bags} bags',
      photoHint: 'Shown on the website and in quotes at once.', stockPhoto: 'Use the original photo',
      saved: 'Saved. The website shows it now.'
    }
  },
  ar: {
    trip: { dropoffOnly: 'الوجهة فقط (بدون نقطة انطلاق)', noRoute: 'لم يوجد طريق: خط مستقيم', mapFailed: 'تعذر تحميل خرائط Google.',
      carOnMap: 'السيارة على الخريطة', openGoogle: 'افتح في خرائط Google' },
    near: {
      title: 'السائقون لهذا الحجز', busy: 'مشغول بهذا الوقت ({ref})', docs: 'الرخصة أو التصريح ينتهي قبل الرحلة', online: 'متصل', onTrip: 'في رحلة', offline: 'غير متصل',
      from: '{km} كم من نقطة الانطلاق', seen: 'آخر موقع {ago}', noLoc: 'لا يوجد موقع بعد (يرسله التطبيق أثناء الرحلات)',
      now: 'الآن', minAgo: 'قبل {n} د', hAgo: 'قبل {n} س', dAgo: 'قبل {n} أيام',
      route: 'المسار {km} كم · حوالي {min} د', routing: 'جاري رسم المسار…', noPoint: 'لا توجد نقطة على الخريطة لهذا العنوان', pickupOnly: 'نقطة الانطلاق فقط (بدون وجهة)'
    },
    drawer: { changeDriver: 'تغيير السائق', changeTo: 'تغيير', removeDriver: 'إزالة السائق',
      confirmRemove: 'إزالة السائق من هذا الحجز؟ سيعود الحجز إلى انتظار سائق.', confirmDone: 'تعليم هذه الرحلة كمكتملة؟' },
    fleet: { removePhoto: 'استخدام الصورة الافتراضية' },
    customers: { verifyConfirm: 'هل تأكدت من هوية صاحب الرقم؟ ستظهر حجوزاته السابقة في التطبيق.', tempPwTitle: 'كلمة مرور مؤقتة' },
    leave: 'لديك تغييرات غير محفوظة. هل تريد مغادرة الصفحة؟',
    pricingEdit: {
      classTitle: 'تعديل الفئة', carTitle: 'تعديل السيارة', nameEn: 'الاسم بالإنجليزية', nameAr: 'الاسم بالعربية', name: 'الاسم',
      seats: 'عدد الركاب', bags: 'عدد الحقائب', seatsBags: '{seats} ركاب · {bags} حقائب',
      photoHint: 'يظهر على الموقع فوراً.', stockPhoto: 'استخدام الصورة الأصلية',
      saved: 'تم الحفظ. التعديل ظاهر على الموقع الآن.'
    }
  }
};
