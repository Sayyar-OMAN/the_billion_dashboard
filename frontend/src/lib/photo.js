/** Car photo: resized in the browser (longest side 1600 px, JPEG 85 %) and sent as a data URL — same as public/js/v2.js */
export const readPhoto = file => new Promise((resolve, reject) => {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP photo'));
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    resolve(c.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as a photo')); };
  img.src = url;
});

/** opens the file picker and resolves with the resized data URL (null when nothing was chosen) */
export function pickPhoto() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = () => { const f = input.files[0]; if (!f) return resolve(null); readPhoto(f).then(resolve, reject); };
    input.click();
  });
}
